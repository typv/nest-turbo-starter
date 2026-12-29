import { LarkIncomingMessage, parseLarkCommand } from './lark-command';

const BOT = 'ou_bot';
const mentions = [
  { key: '@_user_1', openId: BOT },
  { key: '@_user_2', openId: 'ou_khoi' },
  { key: '@_user_3', openId: 'ou_hieu' },
];

function parse(text: string, overrides: Partial<LarkIncomingMessage> = {}) {
  return parseLarkCommand(
    { messageType: 'text', content: JSON.stringify({ text }), mentions, ...overrides },
    BOT,
  );
}

describe('parseLarkCommand', () => {
  it('ignores messages that do not mention the bot', () => {
    expect(parse('tạo Lỗi A @_user_2', { mentions: mentions.slice(1) })).toEqual({
      kind: 'none',
    });
  });

  it('creates an issue for the mentioned member', () => {
    expect(parse('@_user_1 tạo Sửa lỗi tải file @_user_2')).toEqual({
      kind: 'create',
      title: 'Sửa lỗi tải file',
      description: '',
      assigneeOpenId: 'ou_khoi',
    });
  });

  it.each([
    '@_user_1 tạo issue Sửa lỗi giao cho @_user_2',
    '@_user_1 Tạo: Sửa lỗi cho @_user_2',
    '@_user_1 tao task Sửa lỗi giao @_user_2',
    '@_user_1 create Sửa lỗi @_user_2',
    'tạo Sửa lỗi @_user_2 @_user_1',
    // Decomposed Vietnamese, as typed on macOS.
    '@_user_1 tạo Sửa lỗi @_user_2'.normalize('NFD'),
  ])('leaves only the title from %s', (text) => {
    expect(parse(text)).toMatchObject({
      kind: 'create',
      title: 'Sửa lỗi',
      assigneeOpenId: 'ou_khoi',
    });
  });

  it('keeps "giao" and "cho" when they belong to the title', () => {
    expect(parse('@_user_1 tạo Sửa giao diện cho mobile')).toEqual({
      kind: 'create',
      title: 'Sửa giao diện cho mobile',
      description: '',
      assigneeOpenId: undefined,
    });
  });

  it('uses the following lines as the description', () => {
    expect(parse('@_user_1 tạo Lỗi A @_user_2\nBước 1\nBước 2')).toMatchObject({
      title: 'Lỗi A',
      description: 'Bước 1\nBước 2',
    });
  });

  it('reads rich-text messages', () => {
    const content = JSON.stringify({
      title: '',
      content: [
        [
          { tag: 'at', user_id: '@_user_1' },
          { tag: 'text', text: ' tạo Lỗi A ' },
          { tag: 'at', user_id: '@_user_2' },
        ],
        [{ tag: 'text', text: 'Chi tiết' }],
      ],
    });
    expect(parse('', { messageType: 'post', content })).toEqual({
      kind: 'create',
      title: 'Lỗi A',
      description: 'Chi tiết',
      assigneeOpenId: 'ou_khoi',
    });
  });

  it('reassigns an existing issue', () => {
    expect(parse('@_user_1 giao CAP-12 cho @_user_2')).toEqual({
      kind: 'assign',
      issueIdentifier: 'CAP-12',
      assigneeOpenId: 'ou_khoi',
    });
  });

  it('asks for what is missing instead of guessing', () => {
    expect(parse('@_user_1 tạo @_user_2').kind).toBe('missing_title');
    expect(parse('@_user_1 tạo Lỗi A @_user_2 @_user_3').kind).toBe('too_many_assignees');
    expect(parse('@_user_1 giao CAP-12').kind).toBe('help');
    expect(parse('@_user_1 giao @_user_2').kind).toBe('help');
    expect(parse('@_user_1 chào bạn').kind).toBe('help');
    expect(parse('@_user_1').kind).toBe('help');
    expect(parse('', { messageType: 'image', content: '{}' }).kind).toBe('help');
  });
});
