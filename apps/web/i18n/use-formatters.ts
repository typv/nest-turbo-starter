import { useMemo } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { createCostFormatters } from '@/lib/cost-report';
import { formatTimeAgo, formatTimeInStatus } from '@/lib/issue-time-labels';
import { createDateFormatters } from './format';

/** Dates and durations in the current language. */
export function useFormatters() {
   const locale = useLocale();
   const t = useTranslations('catalog');
   return useMemo(
      () => ({
         ...createDateFormatters(locale),
         formatTimeInStatus: (since: string | undefined) => formatTimeInStatus(since, t),
         formatTimeAgo: (since: string) => formatTimeAgo(since, t),
      }),
      [locale, t]
   );
}

/** Months, amounts and shares of the cost pages in the current language. */
export function useCostFormatters() {
   const locale = useLocale();
   return useMemo(() => createCostFormatters(locale), [locale]);
}
