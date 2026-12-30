import { EXPOSED_TOOLS } from '@app/common/lark-agent/agent-tool-catalog';

describe('EXPOSED_TOOLS', () => {
  it('leaves out workspaces, accounts and calendar links', () => {
    const exposed = [...EXPOSED_TOOLS];
    expect(exposed.filter((name) => name.startsWith('workspace_'))).toEqual([]);
    expect(exposed.filter((name) => name.startsWith('member_'))).toEqual([
      'member_list',
      'member_get',
      'member_list_teams',
    ]);
    expect(exposed).not.toContain('cycle_manage_calendar_subscription');
    expect(exposed).toHaveLength(63);
  });
});
