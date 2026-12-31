import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ToolContext } from './tool-registration.util';
import { registerAllTools } from './tools.module';

type Args = Record<string, unknown>;
type ApiCall = [method: string, path: string, payload?: unknown];

const vps = { name: 'VPS', amount: 12.5, currency: 'USD' };
const period = { workspaceId: 'w1', from: '2026-01', to: '2026-12' };
const bill = {
  projectId: null,
  month: '2026-12',
  paymentDate: '2026-12-25',
  ...vps,
  exchangeRate: null,
  note: null,
};

const VALID_CALLS: [tool: string, args: Args, call: ApiCall][] = [
  ['cost_list_bills', period, ['get', '/costs/bills', period]],
  [
    'cost_create_bills',
    { workspaceId: 'w1', projectId: null, month: '2026-12', bills: [vps] },
    [
      'post',
      '/costs/bills',
      {
        workspaceId: 'w1',
        projectId: null,
        month: '2026-12',
        // The API refuses a USD bill that does not say which rate it uses.
        bills: [{ ...vps, exchangeRate: null }],
      },
    ],
  ],
  ['cost_update_bill', { id: 'b/1', ...bill }, ['put', '/costs/bills/b%2F1', bill]],
  ['cost_delete_bill', { id: 'b1', confirm: true }, ['delete', '/costs/bills/b1']],
  [
    'cost_set_exchange_rate',
    { workspaceId: 'w1', month: '2026-12', rate: 26000, scope: 'onward' },
    ['put', '/costs/rates/2026-12', { workspaceId: 'w1', rate: 26000, scope: 'onward' }],
  ],
  [
    'cost_delete_exchange_rate',
    { workspaceId: 'w&1', month: '2026-12', confirm: true },
    ['delete', '/costs/rates/2026-12?workspaceId=w%261'],
  ],
  [
    'target_list',
    { workspaceId: 'w1', archived: true },
    ['get', '/targets', { workspaceId: 'w1', archived: true }],
  ],
  ['target_list_entries', { id: 't1' }, ['get', '/targets/t1/entries']],
  [
    'target_create',
    { workspaceId: 'w1', label: 'Revenue', unit: 'VND', targetValue: 100 },
    [
      'post',
      '/targets',
      { workspaceId: 'w1', label: 'Revenue', unit: 'VND', targetValue: 100 },
    ],
  ],
  [
    'target_update',
    { id: 't1', dueDate: null, archived: false },
    ['patch', '/targets/t1', { dueDate: null, archived: false }],
  ],
  [
    'recurring_task_list',
    { workspaceId: 'w1' },
    ['get', '/recurring-tasks', { workspaceId: 'w1' }],
  ],
  [
    'recurring_task_get_history',
    { id: 'r/1', before: '2026-05' },
    ['get', '/recurring-tasks/r%2F1/history', { before: '2026-05' }],
  ],
  [
    'recurring_task_create',
    { workspaceId: 'w1', name: 'Pay', frequency: 'yearly', dueMonth: 3, dueDay: 15 },
    [
      'post',
      '/recurring-tasks',
      { workspaceId: 'w1', name: 'Pay', frequency: 'yearly', dueMonth: 3, dueDay: 15 },
    ],
  ],
  [
    'recurring_task_update',
    { id: 'r1', dueDay: 20, note: null },
    ['patch', '/recurring-tasks/r1', { dueDay: 20, note: null }],
  ],
  [
    'document_browse',
    { workspaceId: 'w1', folderId: 'f1' },
    ['get', '/documents/browse', { workspaceId: 'w1', folderId: 'f1' }],
  ],
  [
    'document_list_projects',
    { workspaceId: 'w1' },
    ['get', '/documents/projects', { workspaceId: 'w1' }],
  ],
  [
    'document_search',
    { workspaceId: 'w1', q: 'spec' },
    ['get', '/documents/search', { workspaceId: 'w1', q: 'spec' }],
  ],
  ['document_get', { id: 'd1' }, ['get', '/documents/d1']],
  [
    'document_get_architecture',
    { projectId: 'p1' },
    ['get', '/documents/architecture', { projectId: 'p1' }],
  ],
  [
    'document_create_architecture',
    { projectId: 'p1', name: 'Architecture', content: '# Plan' },
    [
      'post',
      '/documents/architecture',
      { projectId: 'p1', name: 'Architecture', content: '# Plan' },
    ],
  ],
  [
    'document_create',
    { workspaceId: 'w1', name: 'Plan', content: '# Plan' },
    ['post', '/documents', { workspaceId: 'w1', name: 'Plan', content: '# Plan' }],
  ],
  [
    'document_update',
    { id: 'd1', folderId: null, pinned: true },
    ['patch', '/documents/d1', { folderId: null, pinned: true }],
  ],
  [
    'document_update_content',
    { id: 'd1', content: 'New', baseContentVersion: 3 },
    ['patch', '/documents/d1', { content: 'New', baseContentVersion: 3 }],
  ],
  ['uptime_list', { workspaceId: 'w1' }, ['get', '/monitors', { workspaceId: 'w1' }]],
  ['uptime_get_project', { id: 'p1' }, ['get', '/projects/p1/monitors']],
];

const monitors = {
  canManage: true,
  items: [{ id: 'm1', host: 'example.com', url: 'https://example.com/?token=secret' }],
};

describe('cost, target, recurring task, document and uptime tools', () => {
  const calls: ApiCall[] = [];
  const client = new Client({ name: 'test', version: '1.0.0' });
  const server = new McpServer({ name: 'test', version: '1.0.0' });

  beforeAll(async () => {
    const record =
      (method: string) =>
      async (...args: [string, unknown?]) => {
        calls.push([method, ...args]);
        if (args[0] === '/monitors') return [{ id: 'p1', ...monitors }];
        return args[0].endsWith('/monitors') ? monitors : { ok: true };
      };
    const api = Object.fromEntries(
      ['get', 'post', 'patch', 'put', 'delete'].map((method) => [method, record(method)]),
    );
    const logger = { info: jest.fn(), error: jest.fn() };
    registerAllTools(server, { client: api, logger } as unknown as ToolContext);
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  });

  beforeEach(() => {
    calls.length = 0;
  });

  afterAll(() => client.close());

  const call = async (name: string, args: Args) => {
    const result = await client.callTool({ name, arguments: args });
    return { isError: !!result.isError, text: (result.content as any)[0].text as string };
  };

  it.each(VALID_CALLS)('%s %j calls the API', async (tool, args, expected) => {
    expect((await call(tool, args)).isError).toBe(false);
    expect(calls).toEqual([expected]);
  });

  it.each(VALID_CALLS.filter(([, args]) => args.confirm))(
    '%s refuses %j without confirmation',
    async (tool, args) => {
      expect((await call(tool, { ...args, confirm: undefined })).isError).toBe(true);
      expect(calls).toEqual([]);
    },
  );

  it.each(['note', 'exchangeRate', 'projectId'])(
    'does not update a bill without its %s, which would be lost',
    async (field) => {
      const args = { id: 'b1', ...bill, [field]: undefined };
      expect((await call('cost_update_bill', args)).isError).toBe(true);
      expect(calls).toEqual([]);
    },
  );

  it('records progress as of now with an id of its own each time', async () => {
    const args = { action: 'record', id: 't1', amount: 1, reason: 'Acme' };
    await call('target_manage_entry', args);
    await call('target_manage_entry', args);
    const [first, second] = calls.map(([, , body]) => body as Args);
    expect(first.id).not.toBe(second.id);
    expect(Math.abs(Date.now() - Date.parse(first.occurredAt as string))).toBeLessThan(
      5_000,
    );
  });

  it.each([
    ['uptime_list', { workspaceId: 'w1' }],
    ['uptime_get_project', { id: 'p1' }],
  ])('%s leaves out addresses, which may hold a token', async (tool, args) => {
    const { text } = await call(tool, args);
    expect(text).toContain('example.com');
    expect(text).not.toContain('secret');
  });
});
