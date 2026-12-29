import { localClock } from './local-clock';

function previousDay(date: string) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

/**
 * The latest reminder time that has passed, as "YYYY-MM-DD HH:mm" in the time zone.
 * Looks back to yesterday, so a 23:59 reminder is not lost when the check runs at 00:00.
 */
export function latestDueSlot(times: string[], now: Date, timezone: string) {
  const current = localClock(now, timezone);
  const today = current.slice(0, 10);
  const due = [previousDay(today), today]
    .flatMap((date) => times.map((time) => `${date} ${time}`))
    .filter((slot) => slot <= current)
    .sort();
  return due.at(-1) ?? null;
}
