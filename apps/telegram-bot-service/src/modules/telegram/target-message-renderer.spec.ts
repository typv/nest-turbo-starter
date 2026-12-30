import {
  isTargetEvent,
  renderTargetMessage,
  TargetEntryPayload,
  TargetReminderPayload,
} from './target-message-renderer';
import { visibleLength } from './telegram-message-renderer';

const base = 'https://pm.example.test';
const entry: TargetEntryPayload = {
  label: 'Doanh thu tháng 1',
  unit: 'đ',
  actorName: 'An',
  amount: 5_000_000,
  reason: 'Hợp đồng Acme',
  achieved: 45_000_000,
  total: 100_000_000,
  path: '/acme/targets',
};
const render = (eventType: string, payload: object) =>
  renderTargetMessage(eventType, JSON.stringify(payload), base);

const target = (overrides: Partial<TargetReminderPayload['targets'][number]> = {}) => ({
  label: 'Khách mới',
  unit: 'khách',
  achieved: 8,
  total: 10,
  dueDate: null,
  overdue: false,
  ...overrides,
});

describe('target message renderer', () => {
  it('reports an entry', () => {
    expect(render('target.progress', entry)).toBe(
      [
        '📈 <b>Doanh thu tháng 1</b>',
        'An vừa ghi nhận +5.000.000 đ',
        'Lý do: Hợp đồng Acme',
        'Đã đạt: 45.000.000 / 100.000.000 đ (45%)',
        'Còn lại: 55.000.000 đ',
        '<a href="https://pm.example.test/acme/targets">Xem target</a>',
      ].join('\n'),
    );
  });

  it('celebrates a reached target and shows what exceeds it', () => {
    const text = render('target.reached', { ...entry, achieved: 105_000_000 })!;
    expect(text).toContain('🎉 <b>Doanh thu tháng 1</b> đã chạm đích!');
    expect(text).toContain('(105%)\nVượt đích: 5.000.000 đ');
    expect(text).not.toContain('Còn lại');

    const exact = render('target.reached', { ...entry, achieved: 100_000_000 })!;
    expect(exact).toContain('(100%)\n<a ');
  });

  it('rounds down, so an unfinished target never reads 100%', () => {
    expect(render('target.progress', { ...entry, achieved: 996, total: 1000 })).toContain(
      '(99%)',
    );
  });

  it('escapes everything users typed', () => {
    const text = render('target.progress', {
      ...entry,
      label: '<b>x',
      unit: '<u>',
      actorName: '<i>',
      reason: '<b>&"',
    })!;
    expect(text).toContain('<b>&lt;b&gt;x</b>');
    expect(text).toContain('&lt;i&gt; vừa ghi nhận');
    expect(text).toContain('Lý do: &lt;b&gt;&amp;&quot;');
    expect(text).not.toMatch(/<u>|<i>/);
  });

  it('reminds of one target', () => {
    const text = render('target.reminder', {
      targetId: 't1',
      workspaceName: 'Acme',
      targets: [target({ label: '<b>x', dueDate: '2026-12-20', overdue: true })],
      moreCount: 0,
      path: '/acme/targets',
    });
    expect(text).toBe(
      [
        '🎯 <b>&lt;b&gt;x</b> — ⚠️ quá hạn 20/12/2026',
        '8 / 10 khách (80%), còn 2 khách',
        '<a href="https://pm.example.test/acme/targets">Xem target</a>',
      ].join('\n'),
    );
  });

  it('still lists the targets of reminders queued by older versions', () => {
    const text = render('target.reminder', {
      workspaceName: 'Acme',
      targets: [
        target({ dueDate: '2026-12-20', overdue: true }),
        target({ label: 'Doanh thu', dueDate: '2027-01-31' }),
        target({ label: 'Bài viết' }),
      ],
      moreCount: 2,
      path: '/acme/targets',
    });
    expect(text).toBe(
      [
        '🎯 Tiến độ target của <b>Acme</b>',
        '<b>Khách mới</b> — ⚠️ quá hạn 20/12/2026\n8 / 10 khách (80%), còn 2 khách',
        '<b>Doanh thu</b> — hạn 31/01/2027\n8 / 10 khách (80%), còn 2 khách',
        '<b>Bài viết</b>\n8 / 10 khách (80%), còn 2 khách',
        'và 2 target khác',
        '<a href="https://pm.example.test/acme/targets">Xem tất cả target</a>',
      ].join('\n\n'),
    );
  });

  it('ignores who a reminder tags, because only Lark can', () => {
    const reminder = {
      workspaceName: 'Acme',
      targets: [target()],
      moreCount: 0,
      path: '/acme/targets',
    };
    const text = render('target.reminder', reminder);
    expect(text).toContain('Khách mới');
    expect(
      render('target.reminder', {
        ...reminder,
        targetId: 't1',
        mentions: [{ name: 'An', openId: 'ou_1' }],
      }),
    ).toBe(text);
  });

  it('fits the longest reminder into one message', () => {
    const text = render('target.reminder', {
      workspaceName: 'W'.repeat(255),
      targets: Array.from({ length: 20 }, () =>
        target({
          label: '&'.repeat(80),
          unit: 'u'.repeat(24),
          achieved: 999_999_999_999,
          total: 1_000_000_000_000,
          dueDate: '2026-12-20',
          overdue: true,
        }),
      ),
      moreCount: 4,
      path: '/acme/targets',
    })!;
    expect(visibleLength(text)).toBeLessThanOrEqual(4096);
    const shown = text.split('⚠️').length - 1;
    expect(shown).toBeGreaterThan(10);
    expect(text).toContain(`và ${24 - shown} target khác`);
    expect(text).toContain('Xem tất cả target');
  });

  it('does not render unknown or broken events', () => {
    expect(render('target.unknown', entry)).toBeNull();
    expect(render('target.progress', { projectName: 'x' })).toBeNull();
    expect(render('target.reminder', { workspaceName: 'x', targets: [] })).toBeNull();
    expect(renderTargetMessage('target.progress', '{', base)).toBeNull();
    expect(isTargetEvent('issue.created')).toBe(false);
  });
});
