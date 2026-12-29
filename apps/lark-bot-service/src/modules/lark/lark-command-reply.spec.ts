import { Client } from '@larksuiteoapi/node-sdk';
import { sendReply, textReply } from './lark-command-reply';

const clientWith = (reply: jest.Mock) =>
  ({ im: { v1: { message: { reply } } } }) as unknown as Client;

describe('sendReply', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('tries again after a network failure, with the same de-duplication key', async () => {
    const reply = jest
      .fn()
      .mockRejectedValueOnce(new Error('getaddrinfo EAI_AGAIN'))
      .mockResolvedValue({ code: 0 });

    const sent = sendReply(clientWith(reply), 'om_1', textReply('ok'));
    await jest.runAllTimersAsync();
    await sent;

    expect(reply).toHaveBeenCalledTimes(2);
    expect(reply.mock.calls.map(([payload]) => payload.data.uuid)).toEqual([
      'om_1',
      'om_1',
    ]);
  });

  it('reports the last failure once the retries are used up', async () => {
    const reply = jest.fn().mockRejectedValue(new Error('offline'));

    const sent = sendReply(clientWith(reply), 'om_1', textReply('ok')).catch(
      (error: Error) => error.message,
    );
    await jest.runAllTimersAsync();

    expect(await sent).toBe('offline');

    expect(reply).toHaveBeenCalledTimes(4);
  });
});
