import { renderRecurringMessage } from './recurring-message-renderer';

const reminder = {
  taskId: 't1',
  period: '2026-12',
  workspaceName: 'Acme',
  name: 'Đóng tiền <VPS> & domain',
  dueDate: '2026-12-25',
  overdue: false,
  mentions: [{ name: 'An', openId: 'ou_an' }],
  path: '/acme/recurring-tasks',
};
const render = (changes: object = {}) =>
  renderRecurringMessage(
    JSON.stringify({ ...reminder, ...changes }),
    'https://pm.example.test',
  );

describe('Telegram recurring task message', () => {
  it('escapes the name and tags nobody', () => {
    expect(render()).toBe(
      [
        '⏰ <b>Đóng tiền &lt;VPS&gt; &amp; domain</b> — hạn 25/12/2026',
        'Chưa làm cho tháng 12/2026',
        '<a href="https://pm.example.test/acme/recurring-tasks">Mở việc định kỳ</a>',
      ].join('\n'),
    );
  });

  it('says when it is overdue', () => {
    expect(render({ overdue: true, period: '2026-12-25' })).toContain(
      '⚠️ quá hạn 25/12/2026\nChưa làm cho ngày 25/12/2026',
    );
  });

  it.each(['', 'null', '{}'])('refuses the payload %j', (payload) => {
    expect(renderRecurringMessage(payload, 'https://pm.example.test')).toBeNull();
  });
});
