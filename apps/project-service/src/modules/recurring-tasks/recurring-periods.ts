import type { RecurringFrequency } from '../../data-access';

/** Reminders of monthly and yearly tasks start this many days before the due date. */
const REMINDER_LEAD_DAYS = 3;
/** How many earlier periods are checked for work that was left undone. */
const LOOKBACK: Record<RecurringFrequency, number> = {
  daily: 31,
  monthly: 12,
  yearly: 5,
};
/** "YYYY-MM-DD", "YYYY-MM" and "YYYY": periods of one frequency compare as text. */
const PERIOD_LENGTH: Record<RecurringFrequency, number> = {
  daily: 10,
  monthly: 7,
  yearly: 4,
};
/** A leap year, so 29 February is a valid yearly due date. */
const LEAP_YEAR = 2028;

export interface RecurringSchedule {
  frequency: RecurringFrequency;
  /** 1-12; yearly tasks only. */
  dueMonth?: number | null;
  /** 1-31; monthly and yearly tasks only. */
  dueDay?: number | null;
}

export interface RecurringSeries extends RecurringSchedule {
  /** Earlier periods do not count. */
  firstPeriod: string;
}

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function dayOf(year: number, month: number, day: number) {
  return isoDate(
    new Date(Date.UTC(year, month - 1, Math.min(day, daysInMonth(year, month)))),
  );
}

/** Explains why a schedule makes no sense; null when it does. */
export function scheduleProblem({
  frequency,
  dueMonth,
  dueDay,
}: RecurringSchedule): string | null {
  if (frequency === 'daily') {
    return dueMonth || dueDay ? 'A daily task has no due date of its own' : null;
  }
  if (!dueDay) return 'dueDay is required';
  if (frequency === 'monthly') return dueMonth ? 'A monthly task has no dueMonth' : null;
  if (!dueMonth) return 'dueMonth is required';
  return dueDay > daysInMonth(LEAP_YEAR, dueMonth)
    ? 'This due date does not exist'
    : null;
}

export function periodOf(frequency: RecurringFrequency, date: string) {
  return date.slice(0, PERIOD_LENGTH[frequency]);
}

export function isPeriodOf(frequency: RecurringFrequency, value: string) {
  if (value.length !== PERIOD_LENGTH[frequency]) return false;
  const date = `${value}-01-01`.slice(0, 10);
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  // Some engines roll 30 February over to March instead of refusing it.
  return !Number.isNaN(parsed.getTime()) && isoDate(parsed) === date;
}

export function shiftPeriod(period: string, amount: number) {
  const [year, month = 1, day = 1] = period.split('-').map(Number);
  const units = period.split('-').length;
  const date = new Date(
    Date.UTC(
      year + (units === 1 ? amount : 0),
      month - 1 + (units === 2 ? amount : 0),
      day + (units === 3 ? amount : 0),
    ),
  );
  return isoDate(date).slice(0, period.length);
}

/** Day 31 falls on the last day of a shorter month. */
export function dueDateOf(
  { frequency, dueMonth, dueDay }: RecurringSchedule,
  period: string,
) {
  if (frequency === 'daily') return period;
  const [year, month] = period.split('-').map(Number);
  return dayOf(year, frequency === 'yearly' ? dueMonth! : month, dueDay!);
}

/** A task created after its due date starts with the next period, so it is not late at once. */
export function firstPeriodFor(schedule: RecurringSchedule, today: string) {
  const period = periodOf(schedule.frequency, today);
  return dueDateOf(schedule, period) < today ? shiftPeriod(period, 1) : period;
}

function remindFrom(schedule: RecurringSchedule, period: string) {
  const due = dueDateOf(schedule, period);
  return schedule.frequency === 'daily' ? due : shiftPeriod(due, -REMINDER_LEAD_DAYS);
}

export function currentPeriod(
  { frequency, firstPeriod }: RecurringSeries,
  today: string,
) {
  const period = periodOf(frequency, today);
  return period < firstPeriod ? firstPeriod : period;
}

/** The period after the current one, once its reminders have started. */
export function upcomingPeriod(task: RecurringSeries, today: string): string | null {
  const next = shiftPeriod(currentPeriod(task, today), 1);
  return remindFrom(task, next) <= today ? next : null;
}

/** The latest period whose reminders have started. */
export function remindedPeriod(task: RecurringSeries, today: string): string | null {
  const next = upcomingPeriod(task, today);
  if (next) return next;
  const current = currentPeriod(task, today);
  const candidates = [current, shiftPeriod(current, -1)];
  return (
    candidates.find(
      (period) => period >= task.firstPeriod && remindFrom(task, period) <= today,
    ) ?? null
  );
}

/** Periods before the current one, newest first, as far back as they are checked. */
export function missedPeriods(task: RecurringSeries, today: string): string[] {
  const current = currentPeriod(task, today);
  return Array.from({ length: LOOKBACK[task.frequency] }, (_, index) =>
    shiftPeriod(current, -index - 1),
  ).filter((period) => period >= task.firstPeriod);
}
