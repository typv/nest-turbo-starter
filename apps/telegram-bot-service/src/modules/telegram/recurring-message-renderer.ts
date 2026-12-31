// Not from '@app/common': its index loads ES modules that Jest cannot.
import {
  isRecurringEvent,
  OPEN_RECURRING_TASKS,
  parseRecurringReminder,
  recurringReminderText,
} from '@app/common/utilities/recurring-message.util';
import { escapeHtml, link } from './telegram-message-renderer';

export { isRecurringEvent };

/** Renders one Telegram message for a recurring task; null when it is not renderable. */
export function renderRecurringMessage(
  payloadJson: string,
  webBaseUrl: string,
): string | null {
  const payload = parseRecurringReminder(payloadJson);
  if (!payload) return null;
  const { name, due, status } = recurringReminderText(payload);
  return [
    `⏰ <b>${escapeHtml(name)}</b> — ${escapeHtml(due)}`,
    escapeHtml(status),
    link(webBaseUrl, payload.path, OPEN_RECURRING_TASKS),
  ].join('\n');
}
