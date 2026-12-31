import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ToolContext } from './tool-registration.util';
import { registerAllTools } from './tools.module';

type Args = Record<string, unknown>;
type ApiCall = [method: string, path: string, payload?: unknown];

/** Every action of every tool whose input is a discriminated union. */
const VALID_CALLS: [tool: string, args: Args, call: ApiCall][] = [
  [
    'team_manage_member',
    { action: 'add', id: 't/1', memberId: 'm1', role: 'lead' },
    ['post', '/teams/t%2F1/members', { memberId: 'm1', role: 'lead' }],
  ],
  [
    'team_manage_member',
    { action: 'remove', id: 't1', memberId: 'm1', confirm: true },
    ['delete', '/teams/t1/members/m1'],
  ],
  [
    'issue_manage_subscription',
    { action: 'subscribe', identifier: 'A-1' },
    ['post', '/issues/A-1/subscription'],
  ],
  [
    'issue_manage_subscription',
    { action: 'unsubscribe', identifier: 'A-1' },
    ['delete', '/issues/A-1/subscription'],
  ],
  [
    'issue_manage_reaction',
    { action: 'add', activityId: 'a1', emoji: 'ok' },
    ['post', '/issues/activities/a1/reactions', { emoji: 'ok' }],
  ],
  [
    'issue_manage_reaction',
    { action: 'remove', activityId: 'a1', emoji: 'ok', confirm: true },
    ['delete', '/issues/activities/a1/reactions/ok'],
  ],
  [
    'issue_manage_relation',
    {
      action: 'add',
      identifier: 'A-1',
      targetIdentifier: 'A-2',
      relationType: 'blocks',
    },
    [
      'post',
      '/issues/A-1/relations',
      { targetIdentifier: 'A-2', relationType: 'blocks' },
    ],
  ],
  [
    'issue_manage_relation',
    { action: 'remove', identifier: 'A-1', relationId: 'r1', confirm: true },
    ['delete', '/issues/A-1/relations/r1'],
  ],
  [
    'project_manage_subscription',
    { action: 'get', id: 'p1' },
    ['get', '/projects/p1/subscription'],
  ],
  [
    'project_manage_subscription',
    { action: 'subscribe', id: 'p1' },
    ['post', '/projects/p1/subscription'],
  ],
  [
    'project_manage_subscription',
    { action: 'unsubscribe', id: 'p1' },
    ['delete', '/projects/p1/subscription'],
  ],
  [
    'project_manage_update',
    { action: 'create', id: 'p1', health: 'on-track', blocks: [{ type: 'p' }] },
    ['post', '/projects/p1/updates', { health: 'on-track', blocks: [{ type: 'p' }] }],
  ],
  [
    'project_manage_update',
    { action: 'edit', id: 'p1', updateId: 'u1', health: 'at-risk' },
    ['patch', '/projects/p1/updates/u1', { health: 'at-risk' }],
  ],
  [
    'project_manage_update',
    { action: 'delete', id: 'p1', updateId: 'u1', confirm: true },
    ['delete', '/projects/p1/updates/u1'],
  ],
  [
    'project_manage_milestone',
    { action: 'create', id: 'p1', name: 'Beta', targetDate: '2027-01-01' },
    ['post', '/projects/p1/milestones', { name: 'Beta', targetDate: '2027-01-01' }],
  ],
  [
    'project_manage_milestone',
    { action: 'toggle', id: 'p1', milestoneId: 'm1' },
    ['patch', '/projects/p1/milestones/m1/toggle'],
  ],
  [
    'cycle_manage_settings',
    { action: 'get', teamId: 't1' },
    ['get', '/cycles/settings', { teamId: 't1' }],
  ],
  [
    'cycle_manage_settings',
    {
      action: 'update',
      teamId: 't1',
      enabled: true,
      durationWeeks: 2,
      startDayOfWeek: 1,
      timeZone: 'UTC',
      cooldownDays: 0,
      upcomingCycleCount: 3,
      autoAddActiveIssues: false,
    },
    [
      'patch',
      '/cycles/settings?teamId=t1',
      {
        enabled: true,
        durationWeeks: 2,
        startDayOfWeek: 1,
        timeZone: 'UTC',
        cooldownDays: 0,
        upcomingCycleCount: 3,
        autoAddActiveIssues: false,
      },
    ],
  ],
  [
    'cycle_manage_calendar_subscription',
    { action: 'get', teamId: 't1' },
    ['get', '/cycles/calendar-subscription', { teamId: 't1' }],
  ],
  [
    'cycle_manage_calendar_subscription',
    { action: 'create', teamId: 't1' },
    ['post', '/cycles/calendar-subscription?teamId=t1'],
  ],
  [
    'cycle_manage_calendar_subscription',
    { action: 'delete', teamId: 't1', confirm: true },
    ['delete', '/cycles/calendar-subscription?teamId=t1'],
  ],
  [
    'label_manage_group',
    { action: 'list', scope: 'issue', workspaceId: 'w1' },
    ['get', '/labels/groups', { scope: 'issue', workspaceId: 'w1' }],
  ],
  [
    'label_manage_group',
    { action: 'create', name: 'Area', scope: 'both', mutuallyExclusive: true },
    ['post', '/labels/groups', { name: 'Area', scope: 'both', mutuallyExclusive: true }],
  ],
  [
    'label_manage_group',
    { action: 'update', id: 'g1', name: 'Area' },
    ['patch', '/labels/groups/g1', { name: 'Area' }],
  ],
  [
    'label_manage_group',
    { action: 'delete', id: 'g1', confirm: true },
    ['delete', '/labels/groups/g1'],
  ],
  [
    'initiative_manage_update',
    { action: 'create', id: 'i1', health: 'on-track' },
    ['post', '/initiatives/i1/updates', { health: 'on-track' }],
  ],
  [
    'initiative_manage_update',
    { action: 'edit', id: 'i1', updateId: 'u1', blocks: [] },
    ['patch', '/initiatives/i1/updates/u1', { blocks: [] }],
  ],
  [
    'initiative_manage_update',
    { action: 'delete', id: 'i1', updateId: 'u1', confirm: true },
    ['delete', '/initiatives/i1/updates/u1'],
  ],
  [
    'initiative_manage_update_reaction',
    { action: 'add', id: 'i1', updateId: 'u1', emoji: 'ok' },
    ['post', '/initiatives/i1/updates/u1/reactions', { emoji: 'ok' }],
  ],
  [
    'initiative_manage_update_reaction',
    { action: 'remove', id: 'i1', updateId: 'u1', emoji: 'ok', confirm: true },
    ['delete', '/initiatives/i1/updates/u1/reactions/ok'],
  ],
  [
    'target_manage_entry',
    {
      action: 'record',
      id: 't/1',
      amount: 5,
      reason: 'Acme',
      occurredAt: '2026-12-29T08:30:00Z',
    },
    [
      'post',
      '/targets/t%2F1/entries',
      {
        id: expect.stringMatching(/^[\da-f-]{36}$/),
        amount: 5,
        reason: 'Acme',
        occurredAt: '2026-12-29T08:30:00Z',
      },
    ],
  ],
  [
    'target_manage_entry',
    { action: 'delete', id: 't1', entryId: 'e1', confirm: true },
    ['delete', '/targets/t1/entries/e1'],
  ],
  [
    'recurring_task_manage_period',
    { action: 'complete', id: 'r/1', period: '2026-12' },
    ['put', '/recurring-tasks/r%2F1/periods/2026-12'],
  ],
  [
    'recurring_task_manage_period',
    { action: 'reopen', id: 'r1', period: '2026-12' },
    ['delete', '/recurring-tasks/r1/periods/2026-12'],
  ],
  [
    'document_manage_folder',
    { action: 'create', workspaceId: 'w1', projectId: 'p1', name: 'Specs' },
    ['post', '/documents/folders', { workspaceId: 'w1', projectId: 'p1', name: 'Specs' }],
  ],
  [
    'document_manage_folder',
    { action: 'update', id: 'f1', parentId: null, name: 'Specs' },
    ['patch', '/documents/folders/f1', { parentId: null, name: 'Specs' }],
  ],
];

const UNION_TOOLS = [...new Set(VALID_CALLS.map(([tool]) => tool))];

describe('tools with one input shape per action', () => {
  const calls: ApiCall[] = [];
  const client = new Client({ name: 'test', version: '1.0.0' });
  const server = new McpServer({ name: 'test', version: '1.0.0' });
  let schemas: Record<string, any>;

  beforeAll(async () => {
    const record =
      (method: string) =>
      async (...args: [string, unknown?]) => {
        calls.push([method, ...args]);
        return { ok: true };
      };
    const api = Object.fromEntries(
      ['get', 'post', 'patch', 'put', 'delete'].map((method) => [method, record(method)]),
    );
    const logger = { info: jest.fn(), error: jest.fn() };
    registerAllTools(server, { client: api, logger } as unknown as ToolContext);
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
    const { tools } = await client.listTools();
    schemas = Object.fromEntries(tools.map((tool) => [tool.name, tool.inputSchema]));
  });

  beforeEach(() => {
    calls.length = 0;
  });

  afterAll(() => client.close());

  const call = async (name: string, args: Args) => {
    const result = await client.callTool({ name, arguments: args });
    return { isError: !!result.isError, text: (result.content as any)[0].text as string };
  };

  it('publishes the parameters of every tool that takes any', () => {
    expect(Object.keys(schemas)).toHaveLength(99);
    const withoutParameters = Object.keys(schemas).filter(
      (name) => !Object.keys(schemas[name].properties ?? {}).length,
    );
    expect(withoutParameters).toEqual(['workspace_list']);
  });

  it('changes a status only by an id that a list tool gives', async () => {
    // The API ignores a category without an id, so a caller would think it had changed.
    for (const tool of [
      'issue_create',
      'issue_update',
      'project_create',
      'project_update',
    ]) {
      expect(schemas[tool].properties).toHaveProperty('statusId');
      expect(schemas[tool].properties).not.toHaveProperty('statusCategory');
    }
    await Promise.all([
      call('issue_list_statuses', { teamId: 't/1' }),
      call('project_list_statuses', { workspaceId: 'w1' }),
    ]);
    expect(calls.map(([, path]) => path)).toEqual([
      '/teams/t%2F1/issue-statuses',
      '/workspaces/w1/project-statuses',
    ]);
  });

  it.each(UNION_TOOLS)('publishes every action and field of %s', (tool) => {
    const variants = VALID_CALLS.filter(([name]) => name === tool).map(
      ([, args]) => args,
    );
    const { type, properties, required } = schemas[tool];

    expect(type).toBe('object');
    expect(required).toEqual(['action']);
    expect(properties.action).toMatchObject({
      type: 'string',
      enum: variants.map((args) => args.action),
    });
    expect(Object.keys(properties)).toEqual(
      expect.arrayContaining(variants.flatMap((args) => Object.keys(args))),
    );
    for (const [field, schema] of Object.entries<any>(properties)) {
      if (field === 'action') continue;
      expect(schema.type ?? schema.anyOf).toBeDefined();
      expect(schema.description).toMatch(/(Required|Optional) /);
    }
  });

  it('describes which actions use a field and keeps its type and description', () => {
    expect(schemas.project_manage_update.properties).toEqual({
      action: { type: 'string', enum: ['create', 'edit', 'delete'] },
      id: { type: 'string', description: 'Project id. Required for every action.' },
      health: {
        type: 'string',
        enum: ['on-track', 'at-risk', 'off-track'],
        description: 'Required when action is create. Optional when action is edit.',
      },
      blocks: {
        type: 'array',
        items: {},
        description:
          'Rich-text content blocks. Required when action is create. Optional when action is edit.',
      },
      updateId: {
        type: 'string',
        description: 'Required when action is edit, delete.',
      },
      confirm: {
        type: 'boolean',
        const: true,
        description:
          'Must be true to execute this destructive action. Required when action is delete.',
      },
    });
    expect(schemas.cycle_manage_settings.properties.durationWeeks).toEqual({
      type: 'integer',
      minimum: 1,
      maximum: 8,
      description: 'Optional when action is update.',
    });
  });

  it('accepts every type of a field that differs between actions', () => {
    expect(schemas.label_manage_group.properties.scope).toEqual({
      anyOf: [
        { type: 'string', enum: ['issue', 'project'] },
        { type: 'string', enum: ['issue', 'project', 'both'] },
      ],
      description: 'Optional when action is list, create, update.',
    });
  });

  it.each(VALID_CALLS)('%s %j calls the API', async (tool, args, expected) => {
    expect(await call(tool, args)).toEqual({
      isError: false,
      text: JSON.stringify({ ok: true }, null, 2),
    });
    expect(calls).toEqual([expected]);
  });

  it('ignores fields that belong to another action', async () => {
    const args = { action: 'get', teamId: 't1', enabled: null, durationWeeks: 99 };
    expect((await call('cycle_manage_settings', args)).isError).toBe(false);
    expect(calls).toEqual([['get', '/cycles/settings', { teamId: 't1' }]]);
  });

  it('lists what is missing from an incomplete call', async () => {
    const { isError, text } = await call('project_manage_update', { action: 'create' });
    expect(isError).toBe(true);
    expect(text).toContain('Invalid arguments for project_manage_update');
    expect(text).toContain('- id: missing');
    expect(text).toContain('- health: missing');
    expect(text).toContain('"on-track"|"at-risk"|"off-track"');
    expect(text).toContain('- blocks: missing');
    expect(calls).toEqual([]);
  });

  it.each([{}, { action: 'archive' }])('lists the actions for %j', async (args) => {
    const { isError, text } = await call('project_manage_update', args);
    expect(isError).toBe(true);
    expect(text).toMatch(/- action: .*'create' \| 'edit' \| 'delete'/);
    expect(calls).toEqual([]);
  });

  it.each(VALID_CALLS.filter(([, args]) => args.confirm))(
    '%s refuses %j without confirmation',
    async (tool, args) => {
      const { confirm: _confirm, ...unconfirmed } = args;
      const refusals = await Promise.all([
        call(tool, unconfirmed),
        call(tool, { ...unconfirmed, confirm: false }),
      ]);
      for (const { isError, text } of refusals) {
        expect(isError).toBe(true);
        expect(text).toMatch(/- confirm: .*expected true/);
      }
      expect(calls).toEqual([]);
    },
  );
});
