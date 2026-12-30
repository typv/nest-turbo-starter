// Not from '@app/common': its index loads ES modules that Jest cannot.
import {
  CALL_FOR_HELP,
  OPEN_UPTIME,
  parseServerStatus,
  serverStatusText,
} from '@app/common/utilities/server-status-message.util';
import type { PostNode } from './lark-command-reply';
import type { LarkMessage } from './lark-message-sender';

const EVERYONE: PostNode = { tag: 'at', user_id: 'all' };
const text = (value: string): PostNode => ({ tag: 'text', text: value });

/** Renders one Lark post for a server event; null when it is not renderable. */
export function renderLarkServerMessage(
  payloadJson: string,
  webBaseUrl: string,
): LarkMessage | null {
  const payload = parseServerStatus(payloadJson);
  if (!payload) return null;
  const { icon, headline, monitorName, lines } = serverStatusText(payload);
  const { mentions, mentionAll, path } = payload;

  const calling = (people: PostNode[]): PostNode[][] => [
    ...lines.map((line) => [text(line)]),
    ...(people.length > 0
      ? [
          [
            text(CALL_FOR_HELP),
            ...people.flatMap((node, i) => (i > 0 ? [text(' '), node] : [node])),
          ],
        ]
      : []),
    [{ tag: 'a', text: OPEN_UPTIME, href: `${webBaseUrl}${path}` }],
  ];
  const tagged = mentions.map(({ name, openId }) =>
    // Lark reads this id as the whole group.
    openId && openId !== 'all'
      ? ({ tag: 'at', user_id: openId } as const)
      : text(`@${name}`),
  );
  const named = mentions.map(({ name }) => text(`@${name}`));
  // Groups can keep bots from tagging everyone, and an account may no longer exist.
  const versions = [
    ...(mentionAll ? [[EVERYONE, ...tagged]] : []),
    ...(tagged.some((node) => node.tag === 'at') ? [tagged] : []),
    named,
  ].map(calling);
  return {
    title: `${icon} ${headline}: ${monitorName}`,
    content: versions[0],
    fallbacks: versions.slice(1),
  };
}
