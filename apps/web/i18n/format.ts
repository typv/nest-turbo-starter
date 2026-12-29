import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale/vi';
import type { Locale } from './locale';

/** Display patterns written for English, with the pattern Vietnamese readers expect instead. */
const VIETNAMESE_PATTERNS = {
   'd': 'd',
   'EEEE': 'EEEE',
   'MMM': "'T'M",
   'MMMM': 'MMMM',
   'MMM d': 'd MMM',
   'MMM dd': 'd MMM',
   'MMM do': 'd MMM',
   'MMM yyyy': 'MM/yyyy',
   'MMM d, yyyy': 'dd/MM/yyyy',
   'MMM dd, yyyy': 'dd/MM/yyyy',
   'MMM do, yyyy': 'dd/MM/yyyy',
} as const;

export type DatePattern = keyof typeof VIETNAMESE_PATTERNS;

/** Dates use the time zone of the reader, never the one of the server. */
export function createDateFormatters(locale: Locale) {
   const intl = locale === 'vi' ? 'vi-VN' : 'en-US';
   const formatDate = (date: Date, pattern: DatePattern) =>
      locale === 'vi'
         ? format(date, VIETNAMESE_PATTERNS[pattern], { locale: vi })
         : format(date, pattern);
   return {
      formatDate,
      /** Month and day of an ISO date, or a dash when it is not set. */
      formatDay: (iso?: string) => (iso ? formatDate(parseISO(iso), 'MMM do') : '—'),
      /** All digits, e.g. 12/29/2026. */
      formatNumericDate: (date: Date) => date.toLocaleDateString(intl),
      formatDateTime: (date: Date) => date.toLocaleString(intl),
      /** e.g. "3 days ago". */
      formatDistance: (date: Date) =>
         formatDistanceToNowStrict(date, {
            addSuffix: true,
            locale: locale === 'vi' ? vi : undefined,
         }),
   };
}

export type FormatDate = ReturnType<typeof createDateFormatters>['formatDate'];
