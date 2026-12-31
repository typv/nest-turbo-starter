// Not from '@app/common': its index loads ES modules that Jest cannot.
import {
  OPEN_RECURRING_TASKS,
  parseRecurringReminder,
  recurringReminderText,
} from '@app/common/utilities/recurring-message.util';
import { type LarkTargetMessage, withMentions } from './lark-target-message';

/** Renders one Lark post for a recurring task; null when it is not renderable. */
export function renderLarkRecurringMessage(
  payloadJson: string,
  webBaseUrl: string,
): LarkTargetMessage | null {
  const payload = parseRecurringReminder(payloadJson);
  if (!payload) return null;
  const { name, due, status } = recurringReminderText(payload);
  return withMentions(
    `⏰ ${name} — ${due}`,
    [
      [{ tag: 'text', text: status }],
      [{ tag: 'a', text: OPEN_RECURRING_TASKS, href: `${webBaseUrl}${payload.path}` }],
    ],
    payload.mentions,
  );
}
