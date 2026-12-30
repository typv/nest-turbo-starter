import {
  Client,
  DefaultCache,
  defaultHttpInstance,
  EventDispatcher,
  LoggerLevel,
  WSClient,
} from '@larksuiteoapi/node-sdk';
import { Logger } from '@nestjs/common';

export interface LarkCredentials {
  appId: string;
  appSecret: string;
  domain: string;
}

/** The SDK sets none, and one request that never ends would stop a worker for good. */
defaultHttpInstance.defaults.timeout = 15_000;

/** Each holds an HTTP stack and a secret; those of changed settings are never used again. */
const MAX_CLIENTS = 100;

const ignore = () => undefined;
/**
 * The SDK logs whole request errors, with the app secret or the message in them, so callers
 * log what they catch instead. A log level cannot do this: the SDK reads `fatal` as unset.
 */
const SILENT_LOGGER = {
  error: ignore,
  warn: ignore,
  info: ignore,
  debug: ignore,
  trace: ignore,
};

const socketLogger = new Logger('LarkSocket');
/** Connection problems the SDK retries by itself are only visible here. Objects are left out. */
const TEXT_LOGGER = {
  ...SILENT_LOGGER,
  error: (...parts: unknown[]) =>
    socketLogger.warn(
      parts
        .flat()
        .filter((part) => typeof part === 'string')
        .join(' '),
    ),
};

/** Least recently used first. */
const clients = new Map<string, Client>();

/**
 * One client per set of credentials, each with its own token cache. The SDK's default cache
 * is keyed by app id alone, which would let a wrong secret use the token of the right one.
 */
export function getLarkClient({ appId, appSecret, domain }: LarkCredentials): Client {
  const key = JSON.stringify([domain, appId, appSecret]);
  const client =
    clients.get(key) ??
    new Client({
      appId,
      appSecret,
      domain,
      logger: SILENT_LOGGER,
      cache: new DefaultCache(),
    });
  clients.delete(key);
  clients.set(key, client);
  if (clients.size > MAX_CLIENTS) clients.delete(clients.keys().next().value!);
  return client;
}

export function createLarkSocket(
  { appId, appSecret, domain }: LarkCredentials,
  callbacks: { onReady: () => void; onError: (error: Error) => void },
): WSClient {
  return new WSClient({
    appId,
    appSecret,
    domain,
    loggerLevel: LoggerLevel.error,
    logger: TEXT_LOGGER,
    handshakeTimeoutMs: 15_000,
    ...callbacks,
  });
}

export function createLarkEventDispatcher() {
  return new EventDispatcher({ loggerLevel: LoggerLevel.error, logger: TEXT_LOGGER });
}
