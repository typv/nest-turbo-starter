import { lookup } from 'node:dns';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { LookupFunction } from 'node:net';
import { isPrivateAddress, literalAddress } from './public-address';

const TIMEOUT_MS = 10_000;
/**
 * Node gives up on an address after 250 ms when the name has more of them. A distant server
 * would then look down from a network where its other address, over IPv6, has no route.
 */
const PATIENT_CONNECTION = { autoSelectFamilyAttemptTimeout: 2_500 };
const BLOCKED = 'blocked_address';
const DNS_ERRORS = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ENODATA', 'ESERVFAIL']);
const TLS_ERRORS =
  /^(CERT_|ERR_TLS_|ERR_SSL_|SELF_SIGNED_|DEPTH_ZERO_|UNABLE_TO_|EPROTO$|HOSTNAME_MISMATCH$)/;

/** Answer only when this server can reach the internet. */
const CONNECTIVITY_URLS = [
  'https://www.google.com/generate_204',
  'https://www.cloudflare.com/cdn-cgi/trace',
];
const CONNECTIVITY_TIMEOUT_MS = 5_000;

/** Characters kept of what a failing server answered, or of the error. */
export const MAX_DETAIL_LENGTH = 1_000;
const MAX_DETAIL_BYTES = MAX_DETAIL_LENGTH * 4;
const DETAIL_TIMEOUT_MS = 2_000;
const READABLE_TYPES = /^$|^text\/|json|xml/i;

export interface ProbeFailure {
  /** Why it counts as down. */
  errorCode: string;
  /** Until the server answered or the call failed. */
  durationMs: number;
  /** Start of the answer, or the error of the system. May repeat the address. */
  detail: string | null;
}

export interface ProbeOptions {
  timeoutMs?: number;
  isBlocked?: (address: string) => boolean;
}

/**
 * Calls a URL once. Returns null when the server answered with a 2xx or 3xx status,
 * otherwise why it counts as down. Redirects are not followed, so a
 * public address cannot send this server to a private one.
 */
export function probeUrl(
  url: string,
  { timeoutMs = TIMEOUT_MS, isBlocked = isPrivateAddress }: ProbeOptions = {},
): Promise<ProbeFailure | null> {
  const startedAt = performance.now();
  const failure = (code: string, detail: string | null): ProbeFailure => ({
    errorCode: code,
    durationMs: Math.round(performance.now() - startedAt),
    detail,
  });
  const target = new URL(url);
  // Node connects to a literal address without calling `lookup`.
  const address = literalAddress(target.hostname);
  if (address && isBlocked(address)) return Promise.resolve(failure(BLOCKED, null));

  return new Promise((resolve) => {
    let answered = false;
    const send = target.protocol === 'https:' ? httpsRequest : httpRequest;
    const request = send(
      target,
      {
        agent: false,
        headers: { 'user-agent': 'Circle-Uptime/1.0', accept: '*/*' },
        lookup: publicLookup(isBlocked),
        ...PATIENT_CONNECTION,
        signal: AbortSignal.timeout(timeoutMs),
      },
      (response) => {
        answered = true;
        const status = response.statusCode ?? 0;
        // Destroying the body must not raise a late error.
        response.on('error', () => undefined);
        if (status >= 200 && status < 400) {
          resolve(null);
          response.destroy();
          return;
        }
        const result = failure(`http_${status}`, null);
        void readStart(response).then((detail) => resolve({ ...result, detail }));
      },
    );
    request.on('error', (error) => {
      // An answer that breaks off is still the answer.
      if (!answered) resolve(failure(errorCode(error), errorDetail(error)));
    });
    request.end();
  });
}

/** Whether a URL points inside a private network. Unknown names are not refused. */
export function leadsToPrivateAddress(url: string): Promise<boolean> {
  const { hostname } = new URL(url);
  const address = literalAddress(hostname);
  if (address) return Promise.resolve(isPrivateAddress(address));
  return new Promise((resolve) => {
    lookup(hostname, { all: true }, (error, addresses) =>
      resolve(!error && addresses.some((entry) => isPrivateAddress(entry.address))),
    );
  });
}

/** Tells an outage of the monitored server from one of this server's own network. */
export async function isOnline(): Promise<boolean> {
  const results = await Promise.all(
    CONNECTIVITY_URLS.map((url) => probeUrl(url, { timeoutMs: CONNECTIVITY_TIMEOUT_MS })),
  );
  return results.includes(null);
}

/** Resolves a name and refuses it when any of its addresses is private. */
function publicLookup(isBlocked: (address: string) => boolean): LookupFunction {
  return (hostname, options, callback) => {
    lookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) return callback(error, '', 0);
      if (addresses.some((entry) => isBlocked(entry.address))) {
        const refusal = Object.assign(new Error('Private address'), { code: BLOCKED });
        return callback(refusal, '', 0);
      }
      // Connecting to exactly these addresses leaves no second, different DNS answer.
      if (options.all) return callback(null, addresses);
      return callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

/** Reads the first characters of an answer; null when it is empty or not text. */
async function readStart(response: IncomingMessage): Promise<string | null> {
  const { 'content-type': type = '', 'content-encoding': encoding = 'identity' } =
    response.headers;
  const chunks: Buffer[] = [];
  const timer = setTimeout(() => response.destroy(), DETAIL_TIMEOUT_MS);
  try {
    if (encoding !== 'identity' || !READABLE_TYPES.test(type)) return null;
    let size = 0;
    for await (const chunk of response as AsyncIterable<Buffer>) {
      chunks.push(chunk);
      size += chunk.length;
      if (size > MAX_DETAIL_BYTES) break;
    }
  } catch {
    // The answer broke off or took too long; its start is still worth keeping.
  } finally {
    clearTimeout(timer);
    response.destroy();
  }
  return shorten(Buffer.concat(chunks).toString('utf8'));
}

/** What the system said, except where the code already says it all. */
function errorDetail(error: Error): string | null {
  const code = errorCode(error);
  if (code === 'timeout' || code === BLOCKED) return null;
  // A name with several addresses fails with one error for each of them.
  const causes = error instanceof AggregateError ? (error.errors as Error[]) : [error];
  return shorten(causes.map(({ message }) => message).join('\n'));
}

function shorten(text: string): string | null {
  // PostgreSQL cannot store the null character.
  const characters = Array.from(text.replaceAll('\0', '').trim());
  if (characters.length === 0) return null;
  return characters.length > MAX_DETAIL_LENGTH
    ? `${characters.slice(0, MAX_DETAIL_LENGTH).join('')}…`
    : characters.join('');
}

function errorCode(error: Error): string {
  const code = (error as NodeJS.ErrnoException).code ?? '';
  if (code === BLOCKED) return BLOCKED;
  if (code === 'ABORT_ERR' || error.name === 'TimeoutError') return 'timeout';
  if (DNS_ERRORS.has(code)) return 'dns';
  return TLS_ERRORS.test(code) ? 'tls' : 'connection';
}
