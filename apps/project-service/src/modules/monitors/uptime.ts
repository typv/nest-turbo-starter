export const HOUR_MS = 60 * 60_000;

export interface HourlyChecks {
  hour: Date;
  checks: number;
  failures: number;
}

export interface Uptime {
  day: number | null;
  week: number | null;
  month: number | null;
}

const WINDOW_HOURS = { day: 24, week: 24 * 7, month: 24 * 30 } as const;

export function startOfHour(date: Date): Date {
  return new Date(Math.floor(date.getTime() / HOUR_MS) * HOUR_MS);
}

/** Start of the longest window, so callers load only the hours they need. */
export function uptimeSince(now: Date): Date {
  return windowStart(now, WINDOW_HOURS.month);
}

/** Percentage of successful checks per window; null when there were no checks. */
export function summarizeUptime(hours: HourlyChecks[], now: Date): Uptime {
  const percent = (windowHours: number) => {
    const start = windowStart(now, windowHours);
    const counted = hours.filter(({ hour }) => hour >= start);
    const checks = counted.reduce((sum, hour) => sum + hour.checks, 0);
    const failures = counted.reduce((sum, hour) => sum + hour.failures, 0);
    // Rounded down, so a window with a failure never reads 100%.
    return checks === 0
      ? null
      : Math.floor(((checks - failures) * 10_000) / checks) / 100;
  };
  return {
    day: percent(WINDOW_HOURS.day),
    week: percent(WINDOW_HOURS.week),
    month: percent(WINDOW_HOURS.month),
  };
}

/** The current hour counts as one of the window's hours. */
function windowStart(now: Date, windowHours: number): Date {
  return new Date(startOfHour(now).getTime() - (windowHours - 1) * HOUR_MS);
}
