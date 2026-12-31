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

  it('tells which bill, target entry and amounts a call is about', () => {
    const names = collectNames({
      items: [
        { id: 'b1', name: 'VPS', month: '2026-12' },
        { id: 't1', label: 'Doanh thu' },
        { id: 'e1', reason: 'Hợp đồng Acme' },
      ],
      rates: [{ month: '2026-12', rate: 26_000 }],
    });
    const text = (tool: string, args: Record<string, unknown>) =>
      describeCall(call(tool, args), names);
    expect(text('cost_delete_bill', { id: 'b1' })).toBe('Xoá hoá đơn VPS (2026-12)');
    expect(
      text('target_manage_entry', { action: 'delete', id: 't1', entryId: 'e1' }),
    ).toBe('Xoá tiến độ của target Doanh thu (mục: Hợp đồng Acme)');
    const bills = [
      { name: 'VPS', amount: 12, currency: 'USD', exchangeRate: null },
      { name: 'Domain', amount: 300_000, currency: 'VND' },
    ];
    expect(text('cost_create_bills', { month: '2026-12', bills })).toBe(
      'Ghi hoá đơn (tháng: 2026-12, hoá đơn: VPS 12 USD, Domain 300000 VND)',
    );
  });

  it('tells which recurring task and period a call is about', () => {
    const names = collectNames({ items: [{ id: 'r1', name: 'Đóng tiền VPS' }] });
    const text = (tool: string, args: Record<string, unknown>) =>
      describeCall(call(tool, args), names);
    const period = { id: 'r1', period: '2026-12' };
    expect(text('recurring_task_manage_period', { action: 'complete', ...period })).toBe(
      'Đánh dấu đã làm việc định kỳ Đóng tiền VPS (kỳ: 2026-12)',
    );
    expect(text('recurring_task_manage_period', { action: 'reopen', ...period })).toBe(
      'Bỏ đánh dấu đã làm việc định kỳ Đóng tiền VPS (kỳ: 2026-12)',
    );
    expect(
      text('recurring_task_create', {
        name: 'Domain',
        frequency: 'yearly',
        dueMonth: 3,
        dueDay: 15,
      }),
    ).toBe(
      'Tạo việc định kỳ (tên: Domain, lặp lại: yearly, tháng đến hạn: 3, ngày đến hạn: 15)',
    );
  });

  it.each([
    ['cost_create_bills', {}, { ids: ['b1'] }, '/costs'],
    ['recurring_task_create', {}, { id: 'r1' }, '/recurring-tasks'],
    ['target_manage_entry', { id: 't1' }, { id: 'e1' }, '/targets'],
    ['document_create', {}, { id: 'd1', kind: 'page' }, '/documents/d1'],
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
      linkOf(call('document_manage_folder', { id: 'f1' }), { id: 'f1' }, URL),
    ).toBeUndefined();
    expect(
      linkOf(call('issue_update', { identifier: 'A-1' }), {}, '/cap'),
    ).toBeUndefined();
  });
});
