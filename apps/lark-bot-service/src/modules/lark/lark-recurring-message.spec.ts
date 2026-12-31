import type { RecurringReminderPayload } from '@app/common/utilities/recurring-message.util';
import { renderLarkRecurringMessage } from './lark-recurring-message';

const reminder: RecurringReminderPayload = {
  taskId: 't1',
  period: '2026-12',
  workspaceName: 'Acme',
  name: 'Đóng tiền VPS',
  dueDate: '2026-12-25',
  overdue: false,
  mentions: [],
  path: '/acme/recurring-tasks',
};
const render = (changes: Partial<RecurringReminderPayload> = {}) =>
  renderLarkRecurringMessage(
    JSON.stringify({ ...reminder, ...changes }),
    'https://pm.example.test',
  );
const body = [
  [{ tag: 'text', text: 'Chưa làm cho tháng 12/2026' }],
  [
    {
      tag: 'a',
      text: 'Mở việc định kỳ',
      href: 'https://pm.example.test/acme/recurring-tasks',
    },
  ],
];

describe('Lark recurring task message', () => {
  it('names the task, its due date and the period', () => {
    expect(render()).toEqual({
      title: '⏰ Đóng tiền VPS — hạn 25/12/2026',
      content: body,
    });
    expect(render({ overdue: true })?.title).toBe(
      '⏰ Đóng tiền VPS — ⚠️ quá hạn 25/12/2026',
    );
  });

  it.each([
    ['2026-12-31', 'Chưa làm cho ngày 31/12/2026'],
    ['2026', 'Chưa làm cho năm 2026'],
  ])('writes the period %s', (period, expected) => {
    expect(render({ period })?.content[0]).toEqual([{ tag: 'text', text: expected }]);
  });

  it('tags the chosen people, but never the whole group', () => {
    const message = render({
      mentions: [
        { name: 'An', openId: 'ou_an' },
        { name: 'Mọi người', openId: 'all' },
      ],
    });
    expect(message?.content).toEqual([
      [
        { tag: 'text', text: 'Nhắc: ' },
        { tag: 'at', user_id: 'ou_an' },
        { tag: 'text', text: ' ' },
        { tag: 'text', text: '@Mọi người' },
      ],
      [{ tag: 'text', text: '' }],
      ...body,
    ]);
    expect(JSON.stringify(message?.untaggedContent)).not.toContain('"at"');
    expect(JSON.stringify(message?.untaggedContent)).toContain('@An');
  });

  it.each(['', 'null', '{}', '{"name":"x"}'])('refuses the payload %j', (payload) => {
    expect(renderLarkRecurringMessage(payload, 'https://pm.example.test')).toBeNull();
  });
});
