export const DEFAULT_TIMEZONE = 'Asia/Ho_Chi_Minh';

/** "YYYY-MM-DD HH:mm" in a time zone; such values compare correctly as text. */
export function localClock(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')} ${value('hour')}:${value('minute')}`;
}

export function localDate(date: Date, timezone: string): string {
  return localClock(date, timezone).slice(0, 10);
}
