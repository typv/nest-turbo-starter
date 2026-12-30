import { TimeoutError } from 'rxjs';

export type LarkFailure =
  /**
   * Transient: try again later. `keepRetrying` marks failures that are not the group's
   * fault (rate limit, Lark outage, network): they never use up attempts.
   */
  | { kind: 'retry'; errorCode: string; retryAfterSeconds: number; keepRetrying: boolean }
  /** Destination or app unusable (bot removed, group gone, wrong secret): stop the group. */
  | { kind: 'disable'; errorCode: string }
  /** Message itself was rejected; retrying will not help. */
  | { kind: 'permanent'; errorCode: string };

/** Lark refused the message as malformed, which may be because of whom it tags. */
export const INVALID_MESSAGE_CODE = 230001;

const WRONG_CREDENTIALS_CODES = [10003, 10014];
/** The last one says that the app lacks a permission. */
const UNUSABLE_GROUP_CODES = [
  230002, 230006, 230018, 230027, 230034, 230035, 230075, 99991672,
];
const REJECTED_MESSAGE_CODES = [INVALID_MESSAGE_CODE, 230022, 230025, 230028];
/** Too many messages to one group, or too many requests by the app. */
const RATE_LIMIT_CODES = [230020, 99991400];
/** The SDK reports a refused token as plain text. */
const TOKEN_ERROR_PATTERN = /tenant_access_token, code: (\d+)/;

interface SdkError {
  isAxiosError?: boolean;
  /** Lark's code when the sender raised the error; Axios puts a text here. */
  code?: unknown;
  message?: string;
  response?: { status: number; data?: { code?: unknown } };
}

export function getLarkErrorCode(error: unknown): number | undefined {
  const { code, message, response } = (error ?? {}) as SdkError;
  const larkCode = response?.data?.code ?? code;
  if (typeof larkCode === 'number') return larkCode;
  const tokenCode = TOKEN_ERROR_PATTERN.exec(message ?? '')?.[1];
  return tokenCode ? Number(tokenCode) : undefined;
}

/** Lark read the message and said no, unlike an outage or a rate limit. */
export function isLarkRefusal(error: unknown): boolean {
  const { response } = (error ?? {}) as SdkError;
  if (response && (response.status === 429 || response.status >= 500)) return false;
  const code = getLarkErrorCode(error);
  return (
    code !== undefined &&
    !RATE_LIMIT_CODES.includes(code) &&
    !WRONG_CREDENTIALS_CODES.includes(code)
  );
}

/** Codes never include Lark's own text, which can repeat parts of the message. */
export function classifyLarkError(error: unknown): LarkFailure {
  const { isAxiosError, response } = (error ?? {}) as SdkError;
  if (response?.status === 429) return retry('lark_429', true);
  if (response && response.status >= 500) return retry('lark_5xx', true);

  const code = getLarkErrorCode(error);
  if (code !== undefined) {
    const errorCode = `lark_${code}`;
    if (WRONG_CREDENTIALS_CODES.includes(code)) {
      return { kind: 'disable', errorCode: 'lark_auth' };
    }
    if (UNUSABLE_GROUP_CODES.includes(code)) return { kind: 'disable', errorCode };
    if (REJECTED_MESSAGE_CODES.includes(code)) return { kind: 'permanent', errorCode };
    return retry(errorCode, RATE_LIMIT_CODES.includes(code));
  }

  if (response) return retry(`lark_${response.status}`, false);
  if (isAxiosError || error instanceof TimeoutError) return retry('lark_network', true);
  return retry('unexpected_error', false);
}

function retry(errorCode: string, keepRetrying: boolean): LarkFailure {
  return { kind: 'retry', errorCode, retryAfterSeconds: 0, keepRetrying };
}
