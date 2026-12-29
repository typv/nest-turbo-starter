import { Server as McpServer } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from '@modelcontextprotocol/sdk/types.js';
import { ConfigService } from '@nestjs/config';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { AgentToolsClient, AgentToolSession, cutResult } from './agent-tools';

const TOOLS: Tool[] = [
  { name: 'issue_list', inputSchema: { type: 'object', properties: {} } },
  {
    name: 'issue_delete',
    description: 'Delete an issue',
    annotations: { destructiveHint: true },
    inputSchema: {
      $schema: 'http://json-schema.org/draft-07/schema#',
      type: 'object',
      properties: { identifier: { type: 'string' }, confirm: { const: true } },
      required: ['identifier', 'confirm'],
    },
  },
  ...[
    'workspace_list',
    'workspace_create',
    'member_create',
    'member_update',
    'cycle_manage_calendar_subscription',
    'brand_new_tool',
  ].map((name): Tool => ({ name, inputSchema: { type: 'object' } })),
];

/** Like mcp-server: stateless, one server per request, with a bearer token. */
describe('AgentToolsClient', () => {
  const signal = new AbortController().signal;
  const calls: { name: string; args: unknown }[] = [];
  let result: { content: { type: 'text'; text: string }[]; isError?: boolean };
  let status = 200;
  let http: Server;
  let tools: AgentToolsClient;
  let session: AgentToolSession;

  beforeAll(async () => {
    http = createServer(async (req, res) => {
      if (req.method !== 'POST') return void res.writeHead(405).end();
      if (req.headers.authorization !== 'Bearer circle_agent_t') {
        return void res.writeHead(401).end();
      }
      if (status !== 200) return void res.writeHead(status).end();
      const server = new McpServer(
        { name: 'test', version: '1.0.0' },
        { capabilities: { tools: {} } },
      );
      server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: TOOLS }));
      server.setRequestHandler(CallToolRequestSchema, ({ params }) => {
        calls.push({ name: params.name, args: params.arguments });
        return result;
      });
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      await transport.handleRequest(req, res);
    });
    await new Promise<void>((resolve) => {
      http.listen(0, '127.0.0.1', resolve);
    });
    const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}/mcp`;
    tools = new AgentToolsClient({ get: () => url } as unknown as ConfigService);
    session = await tools.connect('circle_agent_t', signal);
  });
  beforeEach(() => {
    calls.length = 0;
    status = 200;
  });
  afterAll(async () => {
    await session.close();
    http.closeAllConnections();
    http.close();
  });

  it('offers the listed tools only, without asking the model for confirm', async () => {
    expect(await session.list(signal)).toEqual([
      {
        name: 'issue_list',
        destructive: false,
        definition: {
          type: 'function',
          function: {
            name: 'issue_list',
            parameters: { type: 'object', properties: {} },
          },
        },
      },
      {
        name: 'issue_delete',
        destructive: true,
        definition: {
          type: 'function',
          function: {
            name: 'issue_delete',
            description: 'Delete an issue',
            parameters: {
              type: 'object',
              properties: { identifier: { type: 'string' } },
              required: ['identifier'],
            },
          },
        },
      },
    ]);
  });

  it('runs a call and reads its JSON result', async () => {
    result = { content: [{ type: 'text', text: '{\n  "success": true\n}' }] };
    const call = {
      tool: 'issue_delete',
      args: { identifier: 'A-1' },
      destructive: true,
    };
    expect(await session.call(call, signal)).toEqual({
      status: 'done',
      text: '{"success":true}',
      data: { success: true },
    });
    expect(calls).toEqual([
      { name: 'issue_delete', args: { identifier: 'A-1', confirm: true } },
    ]);
  });

  it('tells a refusal from a call with an unknown end', async () => {
    const call = { tool: 'issue_create', args: {}, destructive: false };
    result = { content: [{ type: 'text', text: 'Forbidden' }], isError: true };
    expect(await session.call(call, signal)).toEqual({
      status: 'failed',
      text: 'Forbidden',
    });
    status = 400;
    expect((await session.call(call, signal)).status).toBe('failed');
    status = 500;
    expect((await session.call(call, signal)).status).toBe('unsure');
    status = 200;
    expect((await session.call(call, AbortSignal.abort())).status).toBe('unsure');
  });

  it('refuses to open with a token the server does not accept', async () => {
    await expect(tools.connect('circle_agent_other', signal)).rejects.toMatchObject({
      code: 401,
    });
  });
});

describe('cutResult', () => {
  it('cuts long results between characters and says so', () => {
    expect(cutResult('ngắn')).toBe('ngắn');
    const cut = cutResult(`a${'ệ'.repeat(10_000)}`);
    expect(Buffer.byteLength(cut)).toBeLessThan(20 * 1024 + 120);
    expect(cut).not.toContain('�');
    expect(cut).toContain('Narrow the query');
  });
});
