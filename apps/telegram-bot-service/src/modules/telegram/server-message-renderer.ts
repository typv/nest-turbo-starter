// Not from '@app/common': its index loads ES modules that Jest cannot.
import {
  CALL_FOR_HELP,
  isServerEvent,
  OPEN_UPTIME,
  parseServerStatus,
  serverStatusText,
} from '@app/common/utilities/server-status-message.util';
import { escapeHtml, link, truncate } from './telegram-message-renderer';

export { isServerEvent };

/** Renders one Telegram message for a server event; null when it is not renderable. */
export function renderServerMessage(
  payloadJson: string,
  webBaseUrl: string,
): string | null {
  const payload = parseServerStatus(payloadJson);
  if (!payload) return null;
  const { icon, headline, monitorName, lines } = serverStatusText(payload);
  // Telegram turns "@username" into a tag by itself, and has none for the whole group.
  const people = payload.mentions.map(({ name, telegramUsername }) =>
    telegramUsername ? `@${telegramUsername}` : escapeHtml(truncate(name, 100)),
  );
  return [
    `${icon} ${headline}: <b>${escapeHtml(monitorName)}</b>`,
    ...lines.map((line) => escapeHtml(truncate(line, 300))),
    ...(people.length > 0 ? [`${CALL_FOR_HELP}${people.join(', ')}`] : []),
    link(webBaseUrl, payload.path, OPEN_UPTIME),
  ].join('\n');
}
