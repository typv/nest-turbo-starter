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
    expect(exposed).toHaveLength(88);
  });

  it('leaves out deleting a recurring task, which also deletes its history', () => {
    expect([...EXPOSED_TOOLS].filter((name) => name.startsWith('recurring_'))).toEqual([
      'recurring_task_list',
      'recurring_task_get_history',
      'recurring_task_create',
      'recurring_task_update',
      'recurring_task_manage_period',
    ]);
  });

  it('leaves out replacing a page, which the model may have read only in part', () => {
    expect(EXPOSED_TOOLS.has('document_get')).toBe(true);
    expect(EXPOSED_TOOLS.has('document_update_content')).toBe(false);
  });
});
