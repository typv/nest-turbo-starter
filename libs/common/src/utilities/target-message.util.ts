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
  /** Missing, like `mentions`, on reminders queued by older versions. */
  targetId?: string;
  workspaceName: string;
  /** One target; older versions listed all targets of the workspace. */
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
  /** People to tag; only Lark can. */
  mentions?: { name: string; openId: string }[];
}

const NUMBER_FORMAT = new Intl.NumberFormat('vi-VN');

export function isTargetEvent(eventType: string) {
  return eventType.startsWith('target.');
}

export function formatTargetNumber(value: number) {
  return NUMBER_FORMAT.format(value);
}

/** Plain text: callers that send markup must escape it. */
export function targetProgressText(achieved: number, total: number, unit: string) {
  // Rounded down, so a target just short of its value never reads 100%.
  const percent = Math.floor((achieved / total) * 100);
  return `${formatTargetNumber(achieved)} / ${formatTargetNumber(total)} ${unit} (${formatTargetNumber(percent)}%)`;
}

/** "8 / 10 khách (80%), còn 2 khách" */
export function targetRemainingText(achieved: number, total: number, unit: string) {
  return `${targetProgressText(achieved, total, unit)}, còn ${formatTargetNumber(total - achieved)} ${unit}`;
}

export function targetDueText(dueDate: string | null, isOverdue: boolean) {
  if (!dueDate) return '';
  const date = dueDate.split('-').reverse().join('/');
  return isOverdue ? ` — ⚠️ quá hạn ${date}` : ` — hạn ${date}`;
}
