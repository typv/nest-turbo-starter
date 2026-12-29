import { errorSummary } from './error-summary';

describe('errorSummary', () => {
  it('names the status and leaves out what the provider wrote', () => {
    const error = Object.assign(new Error('Incorrect API key provided: sk-secret'), {
      status: 401,
      code: 'invalid_api_key',
      headers: { authorization: 'Bearer sk-secret' },
    });
    expect(errorSummary(error)).toBe('Error: status 401, code invalid_api_key');
  });

  it('shortens other messages', () => {
    expect(errorSummary(new TypeError('x'.repeat(500)))).toHaveLength(131);
    expect(errorSummary('text')).toBe('unknown error');
  });
});
