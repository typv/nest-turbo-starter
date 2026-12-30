import {
  TargetEntryPayload,
  TargetReminderPayload,
} from '@app/common/utilities/target-message.util';
import type { PostNode } from './lark-command-reply';
import { renderLarkTargetMessage } from './lark-target-message';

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
const target = (overrides: Partial<TargetReminderPayload['targets'][number]> = {}) => ({
  label: 'Khách mới',
  unit: 'khách',
  achieved: 8,
  total: 10,
  dueDate: null,
  overdue: false,
  ...overrides,
});
const reminder: TargetReminderPayload = {
  targetId: 't1',
  workspaceName: 'Acme',
  targets: [target()],
  moreCount: 0,
  path: '/acme/targets',
  mentions: [],
};
const mentions = [
  { name: 'An', openId: 'ou_an' },
  { name: 'Bình', openId: 'ou_binh' },
];

const render = (eventType: string, payload: object) =>
  renderLarkTargetMessage(eventType, JSON.stringify(payload), 'https://pm.example.test');
/** Shows tags as `<open_id>` and links as `[text](href)`. */
const lines = (content: PostNode[][]) =>
  content.map((line) =>
    line
      .map((node) => {
        if (node.tag === 'at') return `<${node.user_id}>`;
        return node.tag === 'a' ? `[${node.text}](${node.href})` : node.text;
      })
      .join(''),
  );

describe('Lark target message', () => {
  it('reports an entry without tagging anyone', () => {
    const message = render('target.progress', entry)!;
    expect(message.title).toBe('📈 Doanh thu tháng 1');
    expect(lines(message.content)).toEqual([
      'An vừa ghi nhận +5.000.000 đ',
      'Lý do: Hợp đồng Acme',
      'Đã đạt: 45.000.000 / 100.000.000 đ (45%)',
      'Còn lại: 55.000.000 đ',
      '[Xem target](https://pm.example.test/acme/targets)',
    ]);
    expect(message.untaggedContent).toBeUndefined();
  });

  it('celebrates a reached target and shows what exceeds it', () => {
    const over = render('target.reached', { ...entry, achieved: 105_000_000 })!;
    expect(over.title).toBe('🎉 Doanh thu tháng 1 đã chạm đích!');
    expect(lines(over.content)).toContain('Vượt đích: 5.000.000 đ');

    const exact = render('target.reached', { ...entry, achieved: 100_000_000 })!;
    expect(lines(exact.content).join('\n')).toContain('(100%)');
    expect(lines(exact.content).join('\n')).not.toMatch(/Còn lại|Vượt đích/);
  });

  it('rounds down, so an unfinished target never reads 100%', () => {
    const message = render('target.progress', { ...entry, achieved: 996, total: 1000 })!;
    expect(lines(message.content).join('\n')).toContain('(99%)');
  });

  it('lists running targets and tags the chosen people', () => {
    const message = render('target.reminder', {
      ...reminder,
      targets: [
        target({ label: 'Doanh thu', dueDate: '2027-01-31' }),
        target({ dueDate: '2026-12-20', overdue: true }),
        target({ label: 'Bài viết' }),
      ],
      moreCount: 3,
      mentions,
    })!;
    const body = [
      '',
      'Doanh thu — hạn 31/01/2027',
      '8 / 10 khách (80%), còn 2 khách',
      '',
      'Khách mới — ⚠️ quá hạn 20/12/2026',
      '8 / 10 khách (80%), còn 2 khách',
      '',
      'Bài viết',
      '8 / 10 khách (80%), còn 2 khách',
      '',
      'và 3 target khác',
      '[Xem tất cả target](https://pm.example.test/acme/targets)',
    ];
    expect(message.title).toBe('🎯 Tiến độ target của Acme');
    expect(lines(message.content)).toEqual(['Nhắc: <ou_an> <ou_binh>', ...body]);
    expect(lines(message.untaggedContent!)).toEqual(['Nhắc: @An @Bình', ...body]);
  });

  it.each([
    ['nobody is chosen', reminder],
    ['an older version queued it', { ...reminder, mentions: undefined }],
  ])('starts with the progress when %s', (_name, payload) => {
    const message = render('target.reminder', payload)!;
    expect(message.title).toBe('🎯 Khách mới');
    expect(lines(message.content)).toEqual([
      '8 / 10 khách (80%), còn 2 khách',
      '[Xem target](https://pm.example.test/acme/targets)',
    ]);
    expect(message.untaggedContent).toBeUndefined();
  });

  it('reminds of one target and tags its people', () => {
    const message = render('target.reminder', {
      ...reminder,
      targets: [target({ dueDate: '2026-12-20', overdue: true })],
      mentions,
    })!;
    const body = [
      '',
      '8 / 10 khách (80%), còn 2 khách',
      '[Xem target](https://pm.example.test/acme/targets)',
    ];
    expect(message.title).toBe('🎯 Khách mới — ⚠️ quá hạn 20/12/2026');
    expect(lines(message.content)).toEqual(['Nhắc: <ou_an> <ou_binh>', ...body]);
    expect(lines(message.untaggedContent!)).toEqual(['Nhắc: @An @Bình', ...body]);
  });

  it('never tags the whole group in place of a person', () => {
    const message = render('target.reminder', {
      ...reminder,
      mentions: [
        { name: 'An', openId: 'all' },
        { name: 'Bình', openId: 'ou_binh' },
      ],
    })!;
    expect(lines(message.content)[0]).toBe('Nhắc: @An <ou_binh>');
  });

  it('keeps markup in names as text', () => {
    const markup = '<at user_id="all">';
    const message = render('target.reminder', {
      ...reminder,
      targets: [target({ label: markup })],
      mentions: [{ name: markup, openId: 'ou_an' }],
    })!;
    expect(message.content.flat().filter(({ tag }) => tag === 'at')).toEqual([
      { tag: 'at', user_id: 'ou_an' },
    ]);
    expect(message.title).toBe(`🎯 ${markup}`);
    expect(message.untaggedContent!.flat().some(({ tag }) => tag === 'at')).toBe(false);
  });

  it('does not render unknown or broken events', () => {
    expect(render('target.unknown', entry)).toBeNull();
    expect(render('issue.created', entry)).toBeNull();
    expect(render('target.progress', { projectName: 'x' })).toBeNull();
    expect(render('target.reminder', { ...reminder, targets: [] })).toBeNull();
    expect(render('target.reminder', { ...reminder, targets: [null] })).toBeNull();
    expect(renderLarkTargetMessage('target.progress', '{', '')).toBeNull();
    expect(renderLarkTargetMessage('target.progress', 'null', '')).toBeNull();
  });
});
