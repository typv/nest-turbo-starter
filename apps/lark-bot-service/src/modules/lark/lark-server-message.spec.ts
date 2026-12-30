import { renderLarkServerMessage } from './lark-server-message';

const an = { name: 'An', openId: 'ou_an', telegramUsername: 'an_nguyen' };
const binh = { name: 'Bình', openId: null, telegramUsername: null };
const payload = {
  projectName: 'Shop',
  monitorName: 'API',
  host: 'api.example.com',
  errorCode: 'timeout',
  startedAt: '2026-12-30T07:05:00.000Z',
  endedAt: null as string | null,
  timezone: 'Asia/Ho_Chi_Minh',
  mentions: [] as object[],
  mentionAll: false,
  path: '/acme/project/p1/uptime',
};
const render = (changes: Partial<typeof payload> = {}) =>
  renderLarkServerMessage(JSON.stringify({ ...payload, ...changes }), 'https://pm.test')!;
const text = (value: string) => ({ tag: 'text', text: value });
const call = text('Nhờ kiểm tra: ');
const everyone = { tag: 'at', user_id: 'all' };
const tagAn = { tag: 'at', user_id: 'ou_an' };
/** The line that calls people, in each version of the message. */
const calls = (changes: Partial<typeof payload>) => {
  const { content, fallbacks } = render(changes);
  return [content, ...fallbacks!].map((version) =>
    version.find(([node]) => JSON.stringify(node) === JSON.stringify(call))?.slice(1),
  );
};

describe('renderLarkServerMessage', () => {
  it('says what is down, without tags unless people were chosen', () => {
    expect(render()).toEqual({
      title: '🔴 Server chết: API',
      content: [
        [text('Dự án: Shop')],
        [text('Địa chỉ: api.example.com')],
        [text('Lý do: Không trả lời kịp')],
        [text('Lỗi từ: 14:05 30/12/2026')],
        [
          {
            tag: 'a',
            text: 'Xem uptime',
            href: 'https://pm.test/acme/project/p1/uptime',
          },
        ],
      ],
      fallbacks: [],
    });
  });

  it('says that it is back', () => {
    const { title, content } = render({ endedAt: '2026-12-30T07:17:00.000Z' });
    expect(title).toBe('🟢 Server đã sống lại: API');
    expect(content).toContainEqual([text('Đã chết: khoảng 12 phút')]);
  });

  it('tags people with an account, and then only names them', () => {
    expect(calls({ mentions: [an, binh] })).toEqual([
      [tagAn, text(' '), text('@Bình')],
      [text('@An'), text(' '), text('@Bình')],
    ]);
    expect(calls({ mentions: [binh] })).toEqual([[text('@Bình')]]);
  });

  it('tags everyone, then the people, then nobody', () => {
    expect(calls({ mentions: [an], mentionAll: true })).toEqual([
      [everyone, text(' '), tagAn],
      [tagAn],
      [text('@An')],
    ]);
    expect(calls({ mentionAll: true })).toEqual([[everyone], undefined]);
  });

  it('never tags everyone by accident', () => {
    const [first] = calls({
      mentions: [
        { ...an, openId: 'all' },
        { ...binh, name: '<at user_id="all">' },
      ],
    });
    expect(first).toEqual([text('@An'), text(' '), text('@<at user_id="all">')]);
  });

  it.each(['', '{}', 'null'])('refuses %j', (json) => {
    expect(renderLarkServerMessage(json, '')).toBeNull();
  });
});
