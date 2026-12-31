// Not from '@app/common': its index loads ES modules that Jest cannot.
import {
  formatTargetNumber,
  targetDueText,
  TargetEntryPayload,
  targetProgressText,
  targetRemainingText,
  TargetReminderPayload,
} from '@app/common/utilities/target-message.util';
import type { PostNode } from './lark-command-reply';

export interface LarkTargetMessage {
  title: string;
  content: PostNode[][];
  /** The same content with names in place of the tags; set only when there are tags. */
  untaggedContent?: PostNode[][];
}

const text = (value: string): PostNode => ({ tag: 'text', text: value });

function renderEntry(
  payload: TargetEntryPayload,
  isReached: boolean,
  webBaseUrl: string,
): LarkTargetMessage {
  const { label, unit, achieved, total } = payload;
  const difference = total - achieved;
  return {
    title: isReached ? `🎉 ${label} đã chạm đích!` : `📈 ${label}`,
    content: [
      [
        text(
          `${payload.actorName} vừa ghi nhận +${formatTargetNumber(payload.amount)} ${unit}`,
        ),
      ],
      [text(`Lý do: ${payload.reason}`)],
      [text(`Đã đạt: ${targetProgressText(achieved, total, unit)}`)],
      ...(difference > 0
        ? [[text(`Còn lại: ${formatTargetNumber(difference)} ${unit}`)]]
        : []),
      ...(difference < 0
        ? [[text(`Vượt đích: ${formatTargetNumber(-difference)} ${unit}`)]]
        : []),
      [{ tag: 'a', text: 'Xem target', href: `${webBaseUrl}${payload.path}` }],
    ],
  };
}

function renderReminder(
  payload: TargetReminderPayload,
  webBaseUrl: string,
): LarkTargetMessage {
  const mentions = payload.mentions ?? [];
  const isSingle = payload.targets.length === 1 && payload.moreCount === 0;
  const headingOf = ({ label, dueDate, overdue }: TargetReminderPayload['targets'][0]) =>
    `${label}${targetDueText(dueDate, overdue)}`;
  const body: PostNode[][] = [
    ...payload.targets.flatMap((target) => [
      ...(isSingle ? [] : [[text(headingOf(target))]]),
      [text(targetRemainingText(target.achieved, target.total, target.unit))],
      ...(isSingle ? [] : [[text('')]]),
    ]),
    ...(payload.moreCount > 0
      ? [[text(`và ${formatTargetNumber(payload.moreCount)} target khác`)]]
      : []),
    [
      {
        tag: 'a',
        text: isSingle ? 'Xem target' : 'Xem tất cả target',
        href: `${webBaseUrl}${payload.path}`,
      },
    ],
  ];
  const title = isSingle
    ? `🎯 ${headingOf(payload.targets[0])}`
    : `🎯 Tiến độ target của ${payload.workspaceName}`;
  return withMentions(title, body, mentions);
}

/** Puts the people to tag above the message. */
export function withMentions(
  title: string,
  body: PostNode[][],
  mentions: { name: string; openId: string }[],
): LarkTargetMessage {
  if (mentions.length === 0) return { title, content: body };

  const withPeople = (people: PostNode[]) => [
    [
      text('Nhắc: '),
      ...people.flatMap((node, i) => (i > 0 ? [text(' '), node] : [node])),
    ],
    [text('')],
    ...body,
  ];
  return {
    title,
    content: withPeople(
      mentions.map(({ name, openId }) =>
        // Lark reads this id as the whole group.
        openId === 'all' ? text(`@${name}`) : { tag: 'at', user_id: openId },
      ),
    ),
    untaggedContent: withPeople(mentions.map(({ name }) => text(`@${name}`))),
  };
}

/** Renders one Lark post for a target event; null when it is not renderable. */
export function renderLarkTargetMessage(
  eventType: string,
  payloadJson: string,
  webBaseUrl: string,
): LarkTargetMessage | null {
  try {
    const payload = JSON.parse(payloadJson);
    switch (eventType) {
      case 'target.progress':
      case 'target.reached':
        return 'label' in payload
          ? renderEntry(payload, eventType === 'target.reached', webBaseUrl)
          : null;
      case 'target.reminder':
        return payload.targets.length > 0 ? renderReminder(payload, webBaseUrl) : null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}
