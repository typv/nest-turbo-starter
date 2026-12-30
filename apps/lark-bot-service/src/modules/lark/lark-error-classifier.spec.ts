import { TimeoutError } from 'rxjs';
import { classifyLarkError } from './lark-error-classifier';

const httpError = (status: number, data?: unknown) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    isAxiosError: true,
    code: 'ERR_BAD_REQUEST',
    response: { status, data },
  });
const rejected = (code: number) => Object.assign(new Error('rejected'), { code });
const retry = (errorCode: string, keepRetrying: boolean) => ({
  kind: 'retry',
  errorCode,
  retryAfterSeconds: 0,
  keepRetrying,
});

describe('classifyLarkError', () => {
  it.each([230002, 230034, 230018, 230035, 230027, 230006, 230075, 99991672])(
    'stops a group on %i',
    (code) => {
      const expected = { kind: 'disable', errorCode: `lark_${code}` };
      expect(classifyLarkError(httpError(400, { code, msg: 'x' }))).toEqual(expected);
      expect(classifyLarkError(rejected(code))).toEqual(expected);
    },
  );

  it.each([230001, 230022, 230025, 230028])('drops the message on %i', (code) => {
    expect(classifyLarkError(httpError(400, { code }))).toEqual({
      kind: 'permanent',
      errorCode: `lark_${code}`,
    });
  });

  it.each([10003, 10014])(
    'stops a group whose app credentials are wrong (%i)',
    (code) => {
      const expected = { kind: 'disable', errorCode: 'lark_auth' };
      const message = `failed to get tenant_access_token, code: ${code}, msg: secret`;
      expect(classifyLarkError(new Error(message))).toEqual(expected);
      expect(classifyLarkError(httpError(400, { code }))).toEqual(expected);
    },
  );

  it.each([
    ['another token error', 'failed to get tenant_access_token, code: 99, msg: x', 99],
    ['a message still being sent', rejected(230049), 230049],
    ['an unknown code', httpError(400, { code: 123456 }), 123456],
  ])('gives up after some retries on %s', (_name, error, code) => {
    expect(
      classifyLarkError(typeof error === 'string' ? new Error(error) : error),
    ).toEqual(retry(`lark_${code}`, false));
  });

  it.each([
    ['the group limit', httpError(400, { code: 230020 }), 'lark_230020'],
    ['the app limit', httpError(400, { code: 99991400 }), 'lark_99991400'],
    ['HTTP 429', httpError(429, { code: 99991400 }), 'lark_429'],
    ['HTTP 503', httpError(503, '<html>'), 'lark_5xx'],
    [
      'a lost connection',
      Object.assign(new Error(), { isAxiosError: true, code: 'ECONNRESET' }),
      'lark_network',
    ],
    ['a timeout', new TimeoutError(), 'lark_network'],
  ])('keeps retrying on %s', (_name, error, errorCode) => {
    expect(classifyLarkError(error)).toEqual(retry(errorCode, true));
  });

  it('gives up after some retries on anything else', () => {
    expect(classifyLarkError(httpError(404, '<html>'))).toEqual(retry('lark_404', false));
    expect(classifyLarkError(new TypeError('x'))).toEqual(
      retry('unexpected_error', false),
    );
    expect(classifyLarkError(undefined)).toEqual(retry('unexpected_error', false));
  });
});
