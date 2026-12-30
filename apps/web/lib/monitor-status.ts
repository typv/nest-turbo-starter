import type { Locale } from '@/i18n/locale';
import type { MessageKey, Translator } from '@/i18n/types';
import type { Monitor, MonitorStatus } from '@/services/monitors.service';

/** The server refuses more than this. */
export const MAX_MONITORS = 10;

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

const ERROR_LABELS: Record<string, MessageKey<'uptime'>> = {
   timeout: 'errorTimeout',
   dns: 'errorDns',
   tls: 'errorTls',
   connection: 'errorConnection',
   blocked_address: 'errorBlockedAddress',
};

export type MonitorDisplayStatus = MonitorStatus | 'paused';

export function displayStatus({
   enabled,
   status,
}: Pick<Monitor, 'enabled' | 'status'>): MonitorDisplayStatus {
   return enabled ? status : 'paused';
}

/** Why a check failed, e.g. "HTTP 503". */
export function monitorErrorText(code: string, t: Translator<'uptime'>): string {
   const httpStatus = /^http_(\d{3})$/.exec(code)?.[1];
   if (httpStatus) return `HTTP ${httpStatus}`;
   return t(ERROR_LABELS[code] ?? 'errorConnection');
}

/** The server already rounded down, so this only adds the reader's decimal mark. */
export function formatUptime(percent: number, locale: Locale): string {
   const number = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      maximumFractionDigits: 2,
   }).format(percent);
   return `${number}%`;
}

/** Length of an outage in its two largest units. */
export function formatOutage(start: Date, end: Date, t: Translator<'uptime'>): string {
   const minutes = Math.round((end.getTime() - start.getTime()) / MINUTE_MS);
   if (minutes < 1) return t('underAMinute');
   if (minutes < HOUR_MINUTES) return t('minutes', { minutes });
   if (minutes < DAY_MINUTES) {
      return t('hoursMinutes', {
         hours: Math.floor(minutes / HOUR_MINUTES),
         minutes: minutes % HOUR_MINUTES,
      });
   }
   return t('daysHours', {
      days: Math.floor(minutes / DAY_MINUTES),
      hours: Math.floor((minutes % DAY_MINUTES) / HOUR_MINUTES),
   });
}

/** Whether a typed address can be sent; the server checks where it leads. */
export function isWebAddress(value: string): boolean {
   if (!/^https?:\/\//i.test(value)) return false;
   try {
      return Boolean(new URL(value).hostname);
   } catch {
      return false;
   }
}

/** The address leads into a private network. */
export function isBlockedAddress(error: unknown): boolean {
   const data = (error as { data?: { errorCode?: unknown } } | null)?.data;
   return data?.errorCode === 'blocked_address';
}
