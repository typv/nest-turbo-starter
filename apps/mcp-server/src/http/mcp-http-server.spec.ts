import { HttpService } from '@app/core';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { Logger } from 'winston';
import { createMcpHttpServer } from './mcp-http-server';

// The shared packages pull in ESM-only dependencies Jest cannot load.
jest.mock('@app/common', () => ({ NodeEnv: { Local: 'local' } }));
jest.mock('@app/core', () => ({
  HttpService: jest.fn(() => jest.requireActual('axios').create()),
}));

const KEYS: Record<string, string> = { circle_alice: 'alice', circle_bob: 'bob' };

async function listen(server: Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('MCP HTTP server', () => {
  const logged: unknown[] = [];
  const logger = {
    info: (entry: unknown) => logged.push(entry),
    error: (entry: unknown) => logged.push(entry),
  } as unknown as Logger;
  let api: Server;
  let mcp: Server;
  let url: string;

  beforeAll(async () => {
    api = createServer((req, res) => {
      const owner = KEYS[(req.headers.authorization ?? '').replace('Bearer ', '')];
      res.writeHead(owner ? 200 : 401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(owner ? [{ owner }] : { message: 'Invalid API key' }));
    });
    process.env.PROJECT_SERVICE_APP_URL = await listen(api);
    mcp = createMcpHttpServer(new HttpService(), logger);
    url = `${await listen(mcp)}/mcp`;
  });

  afterAll(() => {
    api.close();
    mcp.close();
  });

  const connect = async (key: string) => {
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: { headers: { Authorization: `Bearer ${key}` } },
      }),
    );
    return client;
  };

  it('serves every tool and calls the API as the owner of each key', async () => {
    const [alice, bob] = await Promise.all([
      connect('circle_alice'),
      connect('circle_bob'),
    ]);
    expect((await alice.listTools()).tools).toHaveLength(94);

    const results = await Promise.all(
      [alice, bob, alice].map((client) =>
        client.callTool({ name: 'workspace_list', arguments: {} }),
      ),
    );
    expect(
      results.map((result) => JSON.parse((result.content as any)[0].text)[0].owner),
    ).toEqual(['alice', 'bob', 'alice']);
    expect(JSON.stringify(logged)).not.toContain('circle_alice');
    await Promise.all([alice.close(), bob.close()]);
  });

  const post = (body: string, authorization?: string) =>
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(authorization && { Authorization: authorization }),
      },
      body,
    });
  const listTools = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });

  it.each([undefined, 'Bearer some.jwt.token', 'Bearer circle_revoked'])(
    'rejects authorization %s',
    async (authorization) => {
      const response = await post(listTools, authorization);
      expect(response.status).toBe(401);
      expect(response.headers.get('www-authenticate')).toBe('Bearer');
    },
  );

  it('rejects malformed, oversized and non-POST requests', async () => {
    expect((await post('{', 'Bearer circle_alice')).status).toBe(400);
    expect((await post(' '.repeat(1024 * 1024 + 1), 'Bearer circle_alice')).status).toBe(
      413,
    );
    expect((await fetch(url)).status).toBe(405);
    expect((await fetch(url.replace('/mcp', '/other'))).status).toBe(404);
  });
});
