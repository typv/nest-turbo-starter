import { lookup } from 'node:dns';
import { request as httpRequest } from 'node:http';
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

export interface ProbeOptions {
  timeoutMs?: number;
  isBlocked?: (address: string) => boolean;
}

/**
 * Calls a URL once. Returns null when the server answered with a 2xx or 3xx status,
 * otherwise a code telling why it counts as down. Redirects are not followed, so a
 * public address cannot send this server to a private one.
 */
export function probeUrl(
  url: string,
  { timeoutMs = TIMEOUT_MS, isBlocked = isPrivateAddress }: ProbeOptions = {},
): Promise<string | null> {
  const target = new URL(url);
  // Node connects to a literal address without calling `lookup`.
  const address = literalAddress(target.hostname);
  if (address && isBlocked(address)) return Promise.resolve(BLOCKED);

  return new Promise((resolve) => {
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
        const status = response.statusCode ?? 0;
        resolve(status >= 200 && status < 400 ? null : `http_${status}`);
        // The body is not needed, and destroying it must not raise a late error.
        response.on('error', () => undefined);
        response.destroy();
      },
    );
    request.on('error', (error) => resolve(errorCode(error)));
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

function errorCode(error: Error): string {
  const code = (error as NodeJS.ErrnoException).code ?? '';
  if (code === BLOCKED) return BLOCKED;
  if (code === 'ABORT_ERR' || error.name === 'TimeoutError') return 'timeout';
  if (DNS_ERRORS.has(code)) return 'dns';
  return TLS_ERRORS.test(code) ? 'tls' : 'connection';
}
