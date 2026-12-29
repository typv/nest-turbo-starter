export const MAX_REMINDER_TIMES = 24;

/** Browsers may still list this zone by its former name. */
const RENAMED_ZONES: Record<string, string> = { 'Asia/Saigon': 'Asia/Ho_Chi_Minh' };

/** Every time zone of the browser, always including the current one. */
export function timeZoneOptions(
   current: string,
   supported: string[] = Intl.supportedValuesOf('timeZone')
): string[] {
   const zones = supported.map((zone) => RENAMED_ZONES[zone] ?? zone);
   return [...new Set([...zones, 'UTC', current])].sort();
}

export type ReminderTimeProblem = 'duplicate' | 'tooMany';

export function reminderTimeProblem(times: string[], added: string): ReminderTimeProblem | null {
   if (times.includes(added)) return 'duplicate';
   return times.length >= MAX_REMINDER_TIMES ? 'tooMany' : null;
}
