import { renderServerMessage } from './server-message-renderer';

const payload = {
  projectName: 'Shop',
  monitorName: 'API',
  host: 'api.example.com',
  errorCode: 'http_503',
  startedAt: '2026-12-30T07:05:00.000Z',
  endedAt: null as string | null,
  timezone: 'Asia/Ho_Chi_Minh',
  mentions: [] as object[],
  mentionAll: false,
  path: '/acme/project/p1/uptime',
};
const render = (changes: Partial<typeof payload> = {}) =>
  renderServerMessage(JSON.stringify({ ...payload, ...changes }), 'https://pm.test');

describe('renderServerMessage', () => {
  it('says what is down, why and since when', () => {
    expect(render()).toBe(
      [
        '🔴 Server chết: <b>API</b>',
        'Dự án: Shop',
        'Địa chỉ: api.example.com',
        'Lý do: HTTP 503',
        'Lỗi từ: 14:05 30/12/2026',
        '<a href="https://pm.test/acme/project/p1/uptime">Xem uptime</a>',
      ].join('\n'),
    );
  });

  it('uses the time zone of the workspace', () => {
    expect(render({ timezone: 'America/New_York' })).toContain('02:05 30/12/2026');
    expect(render({ startedAt: '2026-12-30T17:00:00.000Z' })).toContain(
      '00:00 31/12/2026',
    );
  });

  it.each([
    ['timeout', 'Không trả lời kịp'],
    ['dns', 'Không tìm thấy tên miền'],
    ['tls', 'Lỗi chứng chỉ'],
    ['connection', 'Không kết nối được'],
    ['blocked_address', 'Trỏ tới địa chỉ nội bộ'],
    ['something_new', 'Không kết nối được'],
  ])('explains %s', (errorCode, reason) => {
    expect(render({ errorCode })).toContain(`Lý do: ${reason}\n`);
  });

  it.each([
    ['2026-12-30T07:05:20.000Z', 'dưới 1 phút'],
    ['2026-12-30T07:17:00.000Z', 'khoảng 12 phút'],
    ['2026-12-30T09:10:00.000Z', 'khoảng 2 giờ 5 phút'],
    ['2027-01-01T10:05:00.000Z', 'khoảng 2 ngày 3 giờ'],
  ])('says how long it was down until %s', (endedAt, duration) => {
    const message = render({ endedAt });
    expect(message).toContain('🟢 Server đã sống lại: <b>API</b>');
    expect(message).toContain(`Đã chết: ${duration}\n`);
    expect(message).not.toContain('Lý do');
  });

  it('tags accounts and names the others, never everyone', () => {
    const message = render({
      mentions: [
        { name: 'An', openId: 'ou_1', telegramUsername: 'an_nguyen' },
        { name: 'Bình <b>', openId: null, telegramUsername: null },
      ],
      mentionAll: true,
    });
    expect(message).toContain('Nhờ kiểm tra: @an_nguyen, Bình &lt;b&gt;\n');
    expect(message).not.toContain('@all');
  });

  it('keeps markup in names as text', () => {
    const message = render({ monitorName: '<b>x</b>', projectName: 'A & B' });
    expect(message).toContain('<b>&lt;b&gt;x&lt;/b&gt;</b>');
    expect(message).toContain('Dự án: A &amp; B');
  });

  it.each(['', '{}', 'null', '[]'])('refuses %j', (json) => {
    expect(renderServerMessage(json, '')).toBeNull();
  });
});
