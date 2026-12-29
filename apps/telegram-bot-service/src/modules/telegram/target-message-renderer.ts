import {
  escapeHtml,
  link,
  TELEGRAM_MAX_LENGTH,
  truncate,
  visibleLength,
} from './telegram-message-renderer';

/** Mirrors project-service's TargetEntryEventPayload. */
export interface TargetEntryPayload {
  label: string;
  unit: string;
  actorName: string;
  amount: number;
  reason: string;
  achieved: number;
  total: number;
  path: string;
}

/** Mirrors project-service's TargetReminderEventPayload. */
export interface TargetReminderPayload {
  workspaceName: string;
  targets: {
    label: string;
    unit: string;
    achieved: number;
    total: number;
    dueDate: string | null;
    overdue: boolean;
  }[];
  moreCount: number;
  path: string;
}

const NUMBER_FORMAT = new Intl.NumberFormat('vi-VN');

export function isTargetEvent(eventType: string) {
  return eventType.startsWith('target.');
}

function progressText(achieved: number, total: number, unit: string) {
  // Rounded down, so a target just short of its value never reads 100%.
  const percent = Math.floor((achieved / total) * 100);
  return `${NUMBER_FORMAT.format(achieved)} / ${NUMBER_FORMAT.format(total)} ${escapeHtml(unit)} (${NUMBER_FORMAT.format(percent)}%)`;
}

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
    `${escapeHtml(truncate(payload.actorName, 100))} vừa ghi nhận +${NUMBER_FORMAT.format(payload.amount)} ${unit}`,
    `Lý do: ${escapeHtml(payload.reason)}`,
    `Đã đạt: ${progressText(payload.achieved, payload.total, payload.unit)}`,
    ...(difference > 0 ? [`Còn lại: ${NUMBER_FORMAT.format(difference)} ${unit}`] : []),
    ...(difference < 0
      ? [`Vượt đích: ${NUMBER_FORMAT.format(-difference)} ${unit}`]
      : []),
    link(webBaseUrl, payload.path, 'Xem target'),
  ].join('\n');
}

function dueText(dueDate: string | null, isOverdue: boolean) {
  if (!dueDate) return '';
  const date = dueDate.split('-').reverse().join('/');
  return isOverdue ? ` — ⚠️ quá hạn ${date}` : ` — hạn ${date}`;
}

function renderReminder(payload: TargetReminderPayload, webBaseUrl: string) {
  const heading = `🎯 Tiến độ target của <b>${escapeHtml(truncate(payload.workspaceName, 200))}</b>`;
  const blocks = payload.targets.map((target) =>
    [
      `<b>${escapeHtml(target.label)}</b>${dueText(target.dueDate, target.overdue)}`,
      `${progressText(target.achieved, target.total, target.unit)}, còn ${NUMBER_FORMAT.format(target.total - target.achieved)} ${escapeHtml(target.unit)}`,
    ].join('\n'),
  );
  const compose = (shown: number) => {
    const hidden = payload.moreCount + blocks.length - shown;
    return [
      heading,
      ...blocks.slice(0, shown),
      ...(hidden > 0 ? [`và ${NUMBER_FORMAT.format(hidden)} target khác`] : []),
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
