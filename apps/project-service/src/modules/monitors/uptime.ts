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

export type UptimeWindow = keyof typeof WINDOW_HOURS;
export const UPTIME_WINDOWS = Object.keys(WINDOW_HOURS) as UptimeWindow[];

export function startOfHour(date: Date): Date {
  return new Date(Math.floor(date.getTime() / HOUR_MS) * HOUR_MS);
}

/** Start of the longest window, so callers load only the hours they need. */
export function uptimeSince(now: Date): Date {
  return windowStart(now, 'month');
}

/** Percentage of successful checks per window; null when there were no checks. */
export function summarizeUptime(hours: HourlyChecks[], now: Date): Uptime {
  const percent = (window: UptimeWindow) => {
    const start = windowStart(now, window);
    const counted = hours.filter(({ hour }) => hour >= start);
    const checks = counted.reduce((sum, hour) => sum + hour.checks, 0);
    const failures = counted.reduce((sum, hour) => sum + hour.failures, 0);
    return uptimePercent(checks, failures);
  };
  return {
    day: percent('day'),
    week: percent('week'),
    month: percent('month'),
  };
}

/** Rounded down, so a failure never reads 100%; null when there were no checks. */
export function uptimePercent(checks: number, failures: number): number | null {
  return checks === 0 ? null : Math.floor(((checks - failures) * 10_000) / checks) / 100;
}

/** The current hour counts as one of the window's hours. */
export function windowStart(now: Date, window: UptimeWindow): Date {
  return new Date(startOfHour(now).getTime() - (WINDOW_HOURS[window] - 1) * HOUR_MS);
}
