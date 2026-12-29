import { ConfigService } from '@nestjs/config';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { AgentModelClient } from './agent-model-client';

const configWith = (values: Record<string, unknown>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

describe('AgentModelClient', () => {
  const requests: { url: string; authorization: string; body: any }[] = [];
  let answer: { status: number; body: unknown };
  let failuresFirst = 0;
  let server: Server;
  let client: AgentModelClient;

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      requests.push({
        url: req.url,
        authorization: req.headers.authorization,
        body: JSON.parse(Buffer.concat(chunks).toString()),
      });
      if (failuresFirst > 0) {
        failuresFirst -= 1;
        res.writeHead(500, { 'retry-after-ms': '1' }).end();
        return;
      }
      res.writeHead(answer.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(answer.body));
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    client = new AgentModelClient(
      configWith({
        'app.aiApiKey': 'test-key',
        'app.aiModel': 'some-model',
        'app.aiBaseUrl': `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      }),
    );
  });
  beforeEach(() => {
    requests.length = 0;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  const signal = new AbortController().signal;
  const tools = [
    { type: 'function' as const, function: { name: 'issue_list', parameters: {} } },
  ];

  it('returns the message with every field, and sends it back the same', async () => {
    const message = {
      role: 'assistant',
      content: '',
      reasoning_content: 'Cần xem danh sách.',
      tool_calls: [
        { id: 'c1', type: 'function', function: { name: 'issue_list', arguments: '{}' } },
      ],
    };
    answer = {
      status: 200,
      body: {
        choices: [{ message }],
        usage: { prompt_tokens: 12, completion_tokens: 3 },
      },
    };
    const user: ChatCompletionMessageParam = { role: 'user', content: 'hi' };

    const reply = await client.complete({ messages: [user], tools, signal });
    await client.complete({ messages: [user, reply.message], tools, signal });

    expect(reply).toEqual({ message, promptTokens: 12, completionTokens: 3 });
    expect(requests[0]).toEqual({
      url: '/chat/completions',
      authorization: 'Bearer test-key',
      // Nothing else: other providers refuse parameters they do not know.
      body: { model: 'some-model', messages: [user], tools },
    });
    expect(requests[1].body.messages).toEqual([user, message]);
  });

  it('throws when the provider refuses or answers nothing', async () => {
    answer = { status: 401, body: { error: { message: 'bad key' } } };
    await expect(client.complete({ messages: [], tools, signal })).rejects.toMatchObject({
      status: 401,
    });
    answer = { status: 200, body: { choices: [] } };
    await expect(client.complete({ messages: [], tools, signal })).rejects.toThrow(
      'no message',
    );
  });

  it('tries again when the provider fails for a moment', async () => {
    const message = { role: 'assistant', content: 'Xong' };
    answer = { status: 200, body: { choices: [{ message }] } };
    failuresFirst = 3;

    const reply = await client.complete({ messages: [], tools, signal });

    expect(reply.message).toEqual(message);
    expect(requests).toHaveLength(4);
  });

  it('is off without a key', async () => {
    const off = new AgentModelClient(configWith({ 'app.aiApiKey': '' }));
    expect(client.isConfigured()).toBe(true);
    expect(off.isConfigured()).toBe(false);
    await expect(off.complete({ messages: [], tools, signal })).rejects.toThrow(
      'No AI provider',
    );
  });
});
