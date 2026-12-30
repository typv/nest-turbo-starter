import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { TimeoutError } from 'rxjs';
import { type LarkMessage, sendLarkMessage } from './lark-message-sender';
import type { LarkTargetMessage } from './lark-target-message';

interface SentMessage {
  receive_id: string;
  msg_type: string;
  content: string;
  uuid: string;
}

const tagged: LarkTargetMessage = {
  title: 'Private title',
  content: [[{ tag: 'at', user_id: 'ou_1' }]],
  untaggedContent: [[{ tag: 'text', text: '@An' }]],
};
const untagged: LarkTargetMessage = { title: 'T', content: tagged.untaggedContent! };

describe('sendLarkMessage', () => {
  let server: Server;
  let domain: string;
  let sent: { url: string; authorization: string; body: SentMessage }[];
  let replies: { status: number; body: object }[];
  /** Called in place of answering a message. */
  let hanging: (() => void) | undefined;

  beforeAll(async () => {
    server = createServer((request, response) => {
      let raw = '';
      request.on('data', (chunk) => (raw += chunk));
      request.on('end', () => {
        const body = JSON.parse(raw);
        let reply: (typeof replies)[number];
        if (request.url!.includes('tenant_access_token')) {
          reply = {
            status: 200,
            body: {
              code: 0,
              tenant_access_token: `for-${body.app_secret}`,
              expire: 7200,
            },
          };
        } else {
          sent.push({
            url: request.url!,
            authorization: request.headers.authorization!,
            body,
          });
          if (hanging) return hanging();
          reply = replies.shift() ?? { status: 200, body: { code: 0 } };
        }
        response.writeHead(reply.status, { 'content-type': 'application/json' });
        response.end(JSON.stringify(reply.body));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    domain = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  beforeEach(() => {
    sent = [];
    replies = [];
    hanging = undefined;
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const send = (message: LarkTargetMessage, appSecret = 'secret-a') =>
    sendLarkMessage({ appId: 'cli_1', appSecret, domain }, 'oc_1', message, 'delivery-1');
  const rejection = { status: 400, body: { code: 230001, msg: 'invalid' } };
  const contents = () => sent.map(({ body }) => JSON.parse(body.content).vi_vn.content);

  it('posts to the group under the id of the delivery', async () => {
    await send(tagged);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toContain('receive_id_type=chat_id');
    expect(sent[0].body).toEqual({
      receive_id: 'oc_1',
      msg_type: 'post',
      content: JSON.stringify({
        vi_vn: { title: tagged.title, content: tagged.content },
      }),
      uuid: 'delivery-1',
    });
  });

  it.each([
    ['HTTP 400', rejection],
    ['HTTP 200', { ...rejection, status: 200 }],
  ])(
    'sends once more without tags when Lark refuses it with %s',
    async (_name, reply) => {
      replies = [reply];
      await send(tagged);
      expect(contents()).toEqual([tagged.content, tagged.untaggedContent]);
      expect(sent.map(({ body }) => body.uuid)).toEqual(['delivery-1', 'delivery-1']);
    },
  );

  it('reports the second refusal', async () => {
    replies = [rejection, { status: 400, body: { code: 230002 } }];
    await expect(send(tagged)).rejects.toMatchObject({
      response: { data: { code: 230002 } },
    });
    expect(sent).toHaveLength(2);
  });

  it('does not send again without tags or on other errors', async () => {
    replies = [rejection];
    await expect(send(untagged)).rejects.toThrow('status code 400');
    expect(sent).toHaveLength(1);
    replies = [{ status: 200, body: { code: 230002, msg: 'x' } }];
    await expect(send(tagged)).rejects.toMatchObject({ code: 230002 });
    expect(sent).toHaveLength(2);
  });

  describe('with fallbacks', () => {
    const everyone: LarkMessage['content'] = [[{ tag: 'at', user_id: 'all' }]];
    const message: LarkMessage = {
      title: 'T',
      content: everyone,
      fallbacks: [tagged.content, tagged.untaggedContent!],
    };

    it('uses fewer tags after any refusal, until Lark accepts', async () => {
      replies = [{ status: 400, body: { code: 230018 } }];
      await send(message);
      expect(contents()).toEqual([everyone, tagged.content]);

      sent = [];
      replies = [{ status: 200, body: { code: 230018 } }, rejection];
      await send(message);
      expect(contents()).toEqual([everyone, tagged.content, tagged.untaggedContent]);
      expect(new Set(sent.map(({ body }) => body.uuid)).size).toBe(1);
    });

    it('reports the last refusal', async () => {
      replies = [rejection, rejection, { status: 400, body: { code: 230002 } }];
      await expect(send(message)).rejects.toMatchObject({
        response: { data: { code: 230002 } },
      });
      expect(sent).toHaveLength(3);
    });

    it.each([
      ['a rate limit', { status: 400, body: { code: 230020 } }],
      ['HTTP 429', { status: 429, body: { code: 99991400 } }],
      ['an outage', { status: 503, body: { code: 1 } }],
    ])('keeps the tags for later on %s', async (_name, reply) => {
      replies = [reply];
      await expect(send(message)).rejects.toBeDefined();
      expect(sent).toHaveLength(1);
    });
  });

  it('gives up on a request that hangs, without sending it again', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const received = new Promise<void>((resolve) => (hanging = resolve));
    const result = send(tagged).catch((error) => error);
    await received;
    await jest.advanceTimersByTimeAsync(15_000);
    expect(await result).toBeInstanceOf(TimeoutError);
    expect(sent).toHaveLength(1);
  });

  it('never uses the token of another secret', async () => {
    await send(untagged, 'secret-a');
    await send(untagged, 'secret-b');
    expect(sent.map(({ authorization }) => authorization)).toEqual([
      'Bearer for-secret-a',
      'Bearer for-secret-b',
    ]);
  });

  it('prints nothing when sending fails', async () => {
    const methods = ['error', 'warn', 'info', 'log', 'debug', 'trace'] as const;
    const spies = methods.map((method) => jest.spyOn(console, method).mockReturnValue());
    replies = [rejection];
    await expect(send(untagged)).rejects.toThrow('status code 400');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
