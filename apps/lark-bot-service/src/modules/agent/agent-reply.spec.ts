import { BeginLarkAgentTurnResponse } from '@app/common';
import { collectNames, describeCall, linkOf } from './agent-call-text';
import { buildAgentReply } from './agent-reply';
import { AgentOutcome } from './agent-runner';

const URL = 'https://pm.test/cap';
const TURN: BeginLarkAgentTurnResponse = {
  status: 'ok',
  workspaceUrl: URL,
  members: [{ memberId: 'm1', name: 'Khôi', openId: 'ou_1' }],
};
const outcome = (values: Partial<AgentOutcome>): AgentOutcome => ({
  status: 'done',
  text: '',
  reports: [],
  held: [],
  names: new Map(),
  ...values,
});
const call = (tool: string, args: Record<string, unknown>) => ({
  tool,
  args,
  destructive: false,
});

describe('buildAgentReply', () => {
  it('turns member references into tags, and only for linked members', () => {
    const text = '**Xong**\n## Việc của <@m1> và <@m2> <@all>';
    expect(
      buildAgentReply(outcome({ text, names: new Map([['m2', 'Hiếu']]) }), TURN),
    ).toEqual([
      [{ tag: 'text', text: 'Xong' }],
      [
        { tag: 'text', text: 'Việc của ' },
        { tag: 'at', user_id: 'ou_1' },
        { tag: 'text', text: ' và ' },
        { tag: 'text', text: 'Hiếu' },
        { tag: 'text', text: ' ' },
        { tag: 'text', text: 'thành viên chưa nối Lark' },
      ],
    ]);
  });

  it('lists changes from the tool results, with a link to each', () => {
    const reports = [
      {
        call: call('issue_create', { title: 'Lỗi A', assigneeId: 'm1' }),
        result: {
          status: 'done' as const,
          text: '',
          data: { id: 'u1', identifier: 'CAP-9', title: 'Lỗi A' },
        },
      },
      {
        call: call('issue_update', { identifier: 'CAP-2', dueDate: '2027-01-02' }),
        result: { status: 'unsure' as const, text: '' },
      },
      {
        call: call('issue_update', { identifier: 'CAP-3', estimate: 1 }),
        result: { status: 'failed' as const, text: 'Forbidden' },
      },
    ];
    expect(buildAgentReply(outcome({ reports }), TURN)).toEqual([
      [
        { tag: 'text', text: '✅ Tạo issue CAP-9 — Lỗi A (người phụ trách: Khôi) ' },
        { tag: 'a', text: 'Mở trong PM', href: `${URL}/issue/CAP-9` },
      ],
      [
        {
          tag: 'text',
          text: expect.stringMatching(/chưa rõ .*Sửa issue CAP-2 \(hạn: 2027-01-02\)$/),
        },
      ],
      [
        {
          tag: 'text',
          text: '❌ Chưa làm được: Sửa issue CAP-3 (estimate: 1). Lý do: Forbidden',
        },
      ],
    ]);
  });

  it('lists the exact held calls and how to answer', () => {
    const held = [
      call('project_delete', { id: 'p1' }),
      call('team_manage_member', { action: 'add', id: 'CORE', memberId: 'm1' }),
    ];
    const lines = buildAgentReply(
      outcome({ held, names: new Map([['p1', 'Website']]) }),
      TURN,
    ).map(([node]) => 'text' in node && node.text);
    expect(lines).toEqual([
      'Cần bạn xác nhận trước khi thực hiện:',
      '1. Xoá project Website',
      '2. Thêm thành viên vào team CORE (thành viên: Khôi)',
      expect.stringContaining('@bot đồng ý'),
    ]);
  });
});

describe('call text', () => {
  it('finds names in results, but not in content that members write', () => {
    const names = collectNames({
      items: [
        {
          id: 'u1',
          identifier: 'CAP-1',
          title: 'Lỗi',
          project: { id: 'p1', name: 'Web' },
        },
      ],
      descriptionBlocks: [{ id: 'p2', name: 'Giả' }],
    });
    expect([...names]).toEqual([
      ['CAP-1', 'CAP-1 — Lỗi'],
      ['u1', 'CAP-1 — Lỗi'],
      ['p1', 'Web'],
    ]);
  });

  it('shows an unknown action and long or empty values as they are', () => {
    const text = describeCall(
      call('label_manage_group', {
        action: 'merge',
        id: 'g1',
        a: null,
        b: 'x'.repeat(200),
      }),
      new Map(),
    );
    expect(text).toBe(
      `label_manage_group merge g1 (a: bỏ trống, b: ${'x'.repeat(100)}…)`,
    );
  });

  it.each([
    ['issue_add_comment', { identifier: 'CAP-1' }, {}, '/issue/CAP-1'],
    ['project_manage_milestone', { id: 'p 1' }, { id: 'ms1' }, '/project/p%201/overview'],
    ['project_create', { name: 'Web' }, { id: 'p1' }, '/project/p1/overview'],
    ['initiative_update', { id: 'i1' }, {}, '/initiative/i1'],
    ['view_create', {}, { id: 'v1' }, '/view/v1'],
    ['team_update', { id: 'CORE' }, {}, '/team/CORE/overview'],
    ['cycle_update', { id: 'c1' }, { teamId: 'CORE' }, '/team/CORE/cycles'],
  ])('links %s to its page', (tool, args, result, path) => {
    expect(linkOf(call(tool, args), result, URL)).toBe(`${URL}${path}`);
  });

  it('has no link for deleted items, labels, or without a web address', () => {
    expect(linkOf(call('issue_delete', { identifier: 'A-1' }), {}, URL)).toBeUndefined();
    expect(linkOf(call('label_update', { id: 'l1' }), {}, URL)).toBeUndefined();
    expect(
      linkOf(call('issue_update', { identifier: 'A-1' }), {}, '/cap'),
    ).toBeUndefined();
  });
});
