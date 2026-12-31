import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { MessageKey } from '@/i18n/types';
import { useFormatters } from '@/i18n/use-formatters';
import { formatPeriod, toUptimeBuckets, type UptimeBucket } from '@/lib/uptime-buckets';
import { cn } from '@/lib/utils';
import type { MonitorHour, UptimeWindow } from '@/services/monitors.service';
import { useLocale, useTranslations } from 'use-intl';

type BucketState = 'failed' | 'fine' | 'empty';

/** The heights differ too, so the states can be told apart without their colors. */
const MARKS: Record<BucketState, string> = {
   failed: 'h-8 bg-destructive-foreground',
   fine: 'h-5 bg-emerald-500',
   empty: 'h-1 bg-muted-foreground/40',
};
const LEGEND: [BucketState, MessageKey<'uptime'>][] = [
   ['fine', 'withoutFailures'],
   ['failed', 'withFailures'],
   ['empty', 'noData'],
];

function stateOf({ checks, failures }: UptimeBucket): BucketState {
   if (checks === 0) return 'empty';
   return failures > 0 ? 'failed' : 'fine';
}

/** Shows when checks failed; the lists below it tell the same in words. */
export function UptimeStrip({ hours, window }: { hours: MonitorHour[]; window: UptimeWindow }) {
   const t = useTranslations('uptime');
   const locale = useLocale();
   const { formatDistance } = useFormatters();
   const buckets = toUptimeBuckets(hours, window, new Date());
   const failed = buckets.filter((bucket) => stateOf(bucket) === 'failed').length;

   return (
      <div className="space-y-2">
         <div
            role="img"
            aria-label={t('stripLabel', { failed, total: buckets.length })}
            className="flex items-end gap-0.5"
         >
            {buckets.map((bucket) => (
               <Tooltip key={bucket.start.getTime()}>
                  <TooltipTrigger asChild>
                     {/* As tall as the tallest mark, so short ones are easy to point at. */}
                     <div className="group flex h-8 min-w-0 flex-1 items-end">
                        <div
                           className={cn(
                              'w-full rounded-t-xs group-hover:opacity-70',
                              MARKS[stateOf(bucket)]
                           )}
                        />
                     </div>
                  </TooltipTrigger>
                  <TooltipContent>
                     <p>{formatPeriod(bucket.start, bucket.end, locale)}</p>
                     <p className="font-medium text-foreground">
                        {bucket.checks === 0
                           ? t('noData')
                           : t('failuresOfChecks', {
                                failures: bucket.failures,
                                checks: bucket.checks,
                             })}
                     </p>
                  </TooltipContent>
               </Tooltip>
            ))}
         </div>
         <div className="flex justify-between text-xs text-muted-foreground" aria-hidden="true">
            <span>{formatDistance(buckets[0].start)}</span>
            <span>{t('now')}</span>
         </div>
         <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {LEGEND.map(([state, label]) => (
               <li key={state} className="flex items-center gap-1.5">
                  <span
                     className={cn('w-2 rounded-xs', MARKS[state], state !== 'empty' && 'h-2')}
                  />
                  {t(label)}
               </li>
            ))}
         </ul>
      </div>
   );
}
