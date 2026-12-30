import { connectedReply, parseLinkCommand } from './telegram-link-command';

describe('parseLinkCommand', () => {
  it('parses plain and bot-addressed commands', () => {
    expect(parseLinkCommand('/link ABCD2345')).toEqual({
      kind: 'link',
      code: 'ABCD2345',
    });
    expect(parseLinkCommand('  /link@CircleBot   abcd2345 ', 'circlebot')).toEqual({
      kind: 'link',
      code: 'abcd2345',
    });
  });

  it('ignores commands for other bots and unrelated text', () => {
    expect(parseLinkCommand('/link@OtherBot ABCD2345', 'CircleBot')).toEqual({
      kind: 'none',
    });
    expect(parseLinkCommand('hello /link ABCD2345')).toEqual({ kind: 'none' });
    expect(parseLinkCommand('/linkABCD')).toEqual({ kind: 'none' });
    expect(parseLinkCommand('/link ABC DEF')).toEqual({ kind: 'none' });
    expect(parseLinkCommand(undefined)).toEqual({ kind: 'none' });
  });

  it('reports a missing code', () => {
    expect(parseLinkCommand('/link')).toEqual({ kind: 'missing_code' });
  });

  it('answers /link in the language of what was linked', () => {
    expect(connectedReply('workspace', 'A & B')).toBe(
      'Đã kết nối với <b>A &amp; B</b>. Hãy chọn nhóm này trong phần Thông báo của từng target.',
    );
    expect(connectedReply('project', 'Launch')).toContain('Connected to <b>Launch</b>');
    // A project-service that predates the scope type only links projects.
    expect(connectedReply(undefined, 'Launch')).toContain('Project activity');
  });
});
