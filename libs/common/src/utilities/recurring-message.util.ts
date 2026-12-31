/** Mirrors project-service's RecurringReminderEventPayload. */
export interface RecurringReminderPayload {
  taskId: string;
  /** "YYYY-MM-DD", "YYYY-MM" or "YYYY". */
  period: string;
  workspaceName: string;
  name: string;
  /** YYYY-MM-DD */
  dueDate: string;
  overdue: boolean;
  /** People to tag; only Lark can. */
  mentions: { name: string; openId: string }[];
  path: string;
}

/** What both bots say: plain text, so callers that send markup must escape it. */
export interface RecurringReminderText {
  name: string;
  due: string;
  status: string;
}

export const OPEN_RECURRING_TASKS = 'Mở việc định kỳ';

const PERIOD_KINDS = ['năm', 'tháng', 'ngày'];

export function isRecurringEvent(eventType: string) {
  return eventType.startsWith('recurring.');
}

/** Null when the payload does not describe a task. */
export function parseRecurringReminder(
  payloadJson: string,
): RecurringReminderPayload | null {
  try {
    const payload = JSON.parse(payloadJson);
    const isComplete =
      [payload?.name, payload?.period, payload?.dueDate, payload?.path].every(
        (value) => typeof value === 'string',
      ) && Array.isArray(payload.mentions);
    return isComplete ? payload : null;
  } catch {
    return null;
  }
}

export function recurringReminderText({
  name,
  period,
  dueDate,
  overdue,
}: RecurringReminderPayload): RecurringReminderText {
  const parts = period.split('-');
  const due = dueDate.split('-').reverse().join('/');
  return {
    name,
    due: overdue ? `⚠️ quá hạn ${due}` : `hạn ${due}`,
    status: `Chưa làm cho ${PERIOD_KINDS[parts.length - 1]} ${parts.reverse().join('/')}`,
  };
}
