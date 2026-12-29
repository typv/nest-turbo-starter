import type { Translator } from '../i18n/types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const UNITS = [
   ['years', 365 * DAY],
   ['months', 30 * DAY],
   ['weeks', 7 * DAY],
   ['days', DAY],
   ['hours', HOUR],
   ['minutes', MINUTE],
] as const;

/** Compact duration since `since` (e.g. "3d"), or undefined when it is missing or in the future. */
export function formatTimeInStatus(
   since: string | undefined,
   t: Translator<'catalog'>,
   now: number = Date.now()
) {
   const start = since ? Date.parse(since) : NaN;
   if (!Number.isFinite(start) || start > now) return undefined;
   const elapsed = now - start;
   for (const [unit, size] of UNITS) {
      if (elapsed >= size) return t(`duration.${unit}`, { count: Math.floor(elapsed / size) });
   }
   return t('duration.lessThanMinute');
}

/** Age of an activity in minutes, hours or days, like the `timeAgo` text of the API. */
export function formatTimeAgo(since: string, t: Translator<'catalog'>, now: number = Date.now()) {
   const elapsed = now - Date.parse(since);
   if (elapsed < HOUR) {
      return t('duration.minutes', { count: Math.max(1, Math.floor(elapsed / MINUTE)) });
   }
   if (elapsed < DAY) return t('duration.hours', { count: Math.floor(elapsed / HOUR) });
   return t('duration.days', { count: Math.floor(elapsed / DAY) });
}
