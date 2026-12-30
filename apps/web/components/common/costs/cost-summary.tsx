'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { summarize } from '@/lib/cost-report';
import type { CostBill } from '@/services/costs.service';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';

function Stat({
   label,
   value,
   children,
}: {
   label: string;
   value: string;
   children?: React.ReactNode;
}) {
   return (
      <div className="min-w-0 rounded-lg border p-4">
         <dt className="text-xs text-muted-foreground">{label}</dt>
         <dd className="mt-1 text-xl font-semibold break-words">{value}</dd>
         {children && <dd className="mt-1 text-xs text-muted-foreground">{children}</dd>}
      </div>
   );
}

interface CostSummaryProps {
   months: string[];
   bills: CostBill[];
   currentMonth: string;
}

/** Compares the last two months of the period, which need not be the current ones. */
export function CostSummary({ months, bills, currentMonth }: CostSummaryProps) {
   const { formatMonth, formatVnd, formatPercent } = useCostFormatters();
   const t = useTranslations('workspace');

   const { current, previous, change, changeRatio, average } = summarize(months, bills);
   const lastMonth = months.at(-1)!;
   const previousMonth = months.at(-2);
   const isCurrent = lastMonth === currentMonth;
   const sign = change > 0 ? '+' : change < 0 ? '−' : '';
   const Arrow = change > 0 ? ArrowUp : ArrowDown;

   return (
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
         <Stat
            label={
               isCurrent
                  ? t('thisMonthLastMonth', { lastMonth: formatMonth(lastMonth) })
                  : formatMonth(lastMonth)
            }
            value={formatVnd(current)}
         />
         {previousMonth ? (
            <Stat
               label={
                  isCurrent
                     ? t('comparedWithLastMonth')
                     : t('comparedWithPreviousMonth', { previousMonth: formatMonth(previousMonth) })
               }
               value={`${sign}${formatVnd(Math.abs(change))}`}
            >
               <span className="inline-flex items-center gap-1">
                  {change !== 0 && <Arrow className="size-3" aria-hidden />}
                  {changeRatio === null ? '—' : `${sign}${formatPercent(Math.abs(changeRatio))}`}
                  <span>
                     · {isCurrent ? t('lastMonth2') : formatMonth(previousMonth)}{' '}
                     {formatVnd(previous)}
                  </span>
               </span>
            </Stat>
         ) : (
            <Stat label={t('comparedWithTheMonthBefore')} value="—">
               {t('chooseAtLeast2Months')}
            </Stat>
         )}
         <Stat label={t('monthlyAverage')} value={formatVnd(average)}>
            {t('countedFromTheFirstMonth')}
         </Stat>
      </dl>
   );
}
