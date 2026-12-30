import {
  DEFAULT_AGENT_CONFIG,
  LarkAgentConfig,
} from '@app/common/lark-agent/agent-config';
import { classifyCall, findRefusal, readDecision, toToolArguments } from './agent-policy';

const call = (tool: string, args: Record<string, unknown> = {}, destructive = false) => ({
  tool,
  args,
  destructive,
});

describe('classifyCall', () => {
  it.each([
    ['issue_list', {}],
    ['member_get', { id: 'm1' }],
    ['project_manage_subscription', { action: 'get' }],
    ['cycle_manage_settings', { action: 'get' }],
    ['label_manage_group', { action: 'list' }],
  ])('reads with %s %j', (tool, args) => {
    expect(classifyCall(call(tool, args), DEFAULT_AGENT_CONFIG)).toBe('read');
  });

  it.each([
    ['issue_create', {}],
    ['issue_update', {}],
    ['issue_manage_subscription', { action: 'unsubscribe' }],
    ['issue_manage_reaction', { action: 'remove' }],
    ['initiative_manage_update_reaction', { action: 'remove' }],
    ['cycle_manage_settings', { action: 'update' }],
  ])('writes with %s %j', (tool, args) => {
    expect(classifyCall(call(tool, args), DEFAULT_AGENT_CONFIG)).toBe('write');
  });

  it.each([
    ['issue_delete', {}],
    ['project_set_members', {}],
    ['project_update', { memberIds: ['m1'] }],
    ['team_join', {}],
    ['team_manage_member', { action: 'add' }],
    ['team_manage_member', { action: 'remove' }],
    ['issue_manage_relation', { action: 'remove' }],
    ['project_manage_update', { action: 'delete' }],
    ['initiative_manage_update', { action: 'delete' }],
    ['label_manage_group', { action: 'delete' }],
    // Unknown tools and actions are never taken for harmless ones.
    ['issue_purge', {}],
    ['constructor', {}],
    ['project_manage_subscription', { action: 'archive' }],
    ['project_manage_subscription', { action: 'toString' }],
    ['project_manage_subscription', {}],
  ])('waits for the sender with %s %j', (tool, args) => {
    expect(classifyCall(call(tool, args), DEFAULT_AGENT_CONFIG)).toBe('confirm');
  });

  it('waits for the sender when mcp-server marks the tool as destructive', () => {
    expect(classifyCall(call('issue_list', {}, true), DEFAULT_AGENT_CONFIG)).toBe(
      'confirm',
    );
  });
});

describe('with settings', () => {
  const settings = {
    ...DEFAULT_AGENT_CONFIG,
    toolAccess: {
      issue_create: 'confirm',
      issue_update: 'deny',
      issue_list: 'deny',
      // As if the database had been edited by hand.
      issue_delete: 'allow',
      'team_manage_member:add': 'deny',
    },
    requiredFields: { project_create: ['leadId'] },
  } satisfies LarkAgentConfig;

  it.each([
    ['issue_create', {}, 'confirm'],
    ['issue_update', { memberIds: ['m1'] }, 'deny'],
    ['issue_list', {}, 'deny'],
    ['issue_delete', {}, 'confirm'],
    ['team_manage_member', { action: 'add' }, 'deny'],
    ['team_manage_member', { action: 'remove' }, 'confirm'],
    ['team_manage_member', { action: 'other' }, 'confirm'],
    ['project_create', {}, 'write'],
  ])('decides %s %j as %s', (tool, args, access) => {
    expect(classifyCall(call(tool, args), settings)).toBe(access);
  });

  it('refuses what is turned off or incomplete', () => {
    expect(findRefusal(call('issue_update'), settings)).toEqual({ missing: [] });
    expect(findRefusal(call('project_create'), settings)).toEqual({
      missing: ['leadId'],
    });
    expect(findRefusal(call('project_create', { leadId: 'm1' }), settings)).toBe(
      undefined,
    );
  });
});

describe('toToolArguments', () => {
  it('always lists every issue, whatever page the model asks for', () => {
    expect(
      toToolArguments(call('issue_list', { teamId: 't1', limit: 5, offset: 5 })),
    ).toEqual({ teamId: 't1', limit: 1_000, offset: 0 });
  });

  it('adds confirm only where the tool asks for it', () => {
    expect(toToolArguments(call('issue_delete', { identifier: 'A-1' }, true))).toEqual({
      identifier: 'A-1',
      confirm: true,
    });
    expect(toToolArguments(call('issue_manage_reaction', { action: 'remove' }))).toEqual({
      action: 'remove',
      confirm: true,
    });
    expect(toToolArguments(call('team_manage_member', { action: 'add' }))).toEqual({
      action: 'add',
    });
    expect(
      toToolArguments(call('issue_manage_subscription', { action: 'unsubscribe' })),
    ).toEqual({ action: 'unsubscribe' });
  });
});

describe('readDecision', () => {
  it.each(['đồng ý', 'Đồng ý!', ' dong  y ', 'OK.', 'đồng ý'.normalize('NFD')])(
    'confirms with %j',
    (text) => expect(readDecision(text)).toBe('confirm'),
  );
  it.each(['huỷ', 'Hủy', 'huy', 'huỷ'.normalize('NFD')])('cancels with %j', (text) =>
    expect(readDecision(text)).toBe('cancel'),
  );
  it.each(['', 'ok xoá luôn CAP-2', 'không đồng ý', 'huỷ issue CAP-1'])(
    'leaves %j to the model',
    (text) => expect(readDecision(text)).toBeUndefined(),
  );
});
