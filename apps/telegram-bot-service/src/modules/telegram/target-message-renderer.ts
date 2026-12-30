// Not from '@app/common': its index loads ES modules that Jest cannot.
import {
  formatTargetNumber,
  isTargetEvent,
  targetDueText,
  TargetEntryPayload,
  targetProgressText,
  targetRemainingText,
  TargetReminderPayload,
} from '@app/common/utilities/target-message.util';
import {
  escapeHtml,
  link,
  TELEGRAM_MAX_LENGTH,
  truncate,
  visibleLength,
} from './telegram-message-renderer';

export { isTargetEvent };
export type { TargetEntryPayload, TargetReminderPayload };

function renderEntry(
  payload: TargetEntryPayload,
  isReached: boolean,
  webBaseUrl: string,
) {
  const unit = escapeHtml(payload.unit);
  const label = `<b>${escapeHtml(payload.label)}</b>`;
  const difference = payload.total - payload.achieved;
  return [
    isReached ? `🎉 ${label} đã chạm đích!` : `📈 ${label}`,
    `${escapeHtml(truncate(payload.actorName, 100))} vừa ghi nhận +${formatTargetNumber(payload.amount)} ${unit}`,
    `Lý do: ${escapeHtml(payload.reason)}`,
    `Đã đạt: ${escapeHtml(targetProgressText(payload.achieved, payload.total, payload.unit))}`,
    ...(difference > 0 ? [`Còn lại: ${formatTargetNumber(difference)} ${unit}`] : []),
    ...(difference < 0 ? [`Vượt đích: ${formatTargetNumber(-difference)} ${unit}`] : []),
    link(webBaseUrl, payload.path, 'Xem target'),
  ].join('\n');
}

function renderReminder(payload: TargetReminderPayload, webBaseUrl: string) {
  const blocks = payload.targets.map((target) =>
    [
      `<b>${escapeHtml(target.label)}</b>${targetDueText(target.dueDate, target.overdue)}`,
      escapeHtml(targetRemainingText(target.achieved, target.total, target.unit)),
    ].join('\n'),
  );
  if (blocks.length === 1 && payload.moreCount === 0) {
    return `🎯 ${blocks[0]}\n${link(webBaseUrl, payload.path, 'Xem target')}`;
  }

  // Only older versions queued reminders with several targets.
  const heading = `🎯 Tiến độ target của <b>${escapeHtml(truncate(payload.workspaceName, 200))}</b>`;
  const compose = (shown: number) => {
    const hidden = payload.moreCount + blocks.length - shown;
    return [
      heading,
      ...blocks.slice(0, shown),
      ...(hidden > 0 ? [`và ${formatTargetNumber(hidden)} target khác`] : []),
      link(webBaseUrl, payload.path, 'Xem tất cả target'),
    ].join('\n\n');
  };

  // Long names can exceed Telegram's limit: leave out the least urgent targets.
  let shown = blocks.length;
  while (shown > 1 && visibleLength(compose(shown)) > TELEGRAM_MAX_LENGTH) shown -= 1;
  return compose(shown);
}

/** Renders one Telegram message for a target event; null when it is not renderable. */
export function renderTargetMessage(
  eventType: string,
  payloadJson: string,
  webBaseUrl: string,
): string | null {
  let payload: unknown;
  try {
    payload = JSON.parse(payloadJson);
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;

  switch (eventType) {
    case 'target.progress':
    case 'target.reached':
      return 'label' in payload
        ? renderEntry(
            payload as TargetEntryPayload,
            eventType === 'target.reached',
            webBaseUrl,
          )
        : null;
    case 'target.reminder': {
      const reminder = payload as TargetReminderPayload;
      return Array.isArray(reminder.targets) && reminder.targets.length > 0
        ? renderReminder(reminder, webBaseUrl)
        : null;
    }
    default:
      return null;
  }
}
