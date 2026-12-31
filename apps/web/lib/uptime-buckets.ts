import type { Locale } from '@/i18n/locale';
import type { MonitorHour, UptimeWindow } from '@/services/monitors.service';

const HOUR_MS = 60 * 60_000;
const WINDOW_HOURS: Record<UptimeWindow, number> = { day: 24, week: 24 * 7, month: 24 * 30 };
/** Hours in one part of the strip; a month is shown by day. */
const STEP_HOURS = { day: 1, week: 6, month: 24 } as const;

export interface UptimeBucket {
   start: Date;
   end: Date;
   checks: number;
   failures: number;
}

/**
 * Divides a window into parts that start on the clock of the reader. Parts without
 * checks are included, so gaps stay visible.
 */
export function toUptimeBuckets(
   hours: Pick<MonitorHour, 'hour' | 'checks' | 'failures'>[],
   window: UptimeWindow,
   now: Date
): UptimeBucket[] {
   const step = STEP_HOURS[window];
   const currentHour = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS;
   const windowStart = new Date(currentHour - (WINDOW_HOURS[window] - 1) * HOUR_MS);
   const buckets: UptimeBucket[] = [];
   for (let start = windowStart; start <= now; ) {
      const end = nextStart(start, step);
      const inside = hours.filter(({ hour }) => {
         const time = Date.parse(hour);
         return time >= start.getTime() && time < end.getTime();
      });
      buckets.push({
         start,
         end,
         checks: inside.reduce((sum, { checks }) => sum + checks, 0),
         failures: inside.reduce((sum, { failures }) => sum + failures, 0),
      });
      start = end;
   }
   return buckets;
}

function nextStart(start: Date, step: number): Date {
   // Hours of the server are whole hours, also where the clock is half an hour off.
   if (step === 1) return new Date(start.getTime() + HOUR_MS);
   const hour = (Math.floor(start.getHours() / step) + 1) * step;
   return new Date(start.getFullYear(), start.getMonth(), start.getDate(), hour);
}

/** e.g. "12/31, 8:00 – 9:00 AM", or only the date for a whole day. */
export function formatPeriod(start: Date, end: Date, locale: Locale): string {
   const intl = locale === 'vi' ? 'vi-VN' : 'en-US';
   const isWholeDay = start.getHours() === 0 && end.getHours() === 0 && end > start;
   if (isWholeDay) return start.toLocaleDateString(intl);
   return new Intl.DateTimeFormat(intl, {
      day: 'numeric',
      month: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
   }).formatRange(start, end);
}

/** How long a call took in seconds, e.g. "0.21 sec". */
export function formatCallTime(milliseconds: number, locale: Locale): string {
   return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      style: 'unit',
      unit: 'second',
      maximumFractionDigits: 2,
   }).format(milliseconds / 1000);
}
