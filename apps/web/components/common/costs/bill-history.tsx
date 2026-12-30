'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'use-intl';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCostReport } from '@/hooks/queries/use-costs-query';
import { useCostFormatters } from '@/i18n/use-formatters';
import { filterBills, inYear, monthSection, monthsOfYear } from '@/lib/cost-report';
import { type BillActions, MonthBills } from './bill-list';
import { YEARS_AROUND } from './month-select';

interface BillHistoryProps {
   /** The month on screen, YYYY-MM. */
   month: string;
   currentMonth: string;
   /** Set on the page of a project. */
   projectId?: string;
   /** Shows the bills of one project only. */
   projectFilter: string | null;
   actions: BillActions;
   onMonthChange: (month: string) => void;
}

/** Every bill ever recorded, one month at a time, whatever the period of the charts. */
export function BillHistory({
   month,
   currentMonth,
   projectId,
   projectFilter,
   actions,
   onMonthChange,
}: BillHistoryProps) {
   const t = useTranslations('workspace');
   const tCatalog = useTranslations('catalog');
   const { formatMonth, formatShortMonthName, formatVnd, formatCompactVnd } = useCostFormatters();
   const { orgId } = useParams<{ orgId: string }>();

   const year = Number(month.slice(0, 4));
   const months = monthsOfYear(year);
   // From the December before, so that January can be copied from it.
   const { data, error, isPlaceholderData, refetch } = useCostReport(
      { workspaceId: orgId, from: `${year - 1}-12`, to: `${year}-12`, projectId },
      true
   );
   const isReady = data && !isPlaceholderData;
   const bills = isReady ? filterBills(data.items, projectFilter) : [];
   const totals = months.map((entry) => monthSection(entry, bills, currentMonth).total);
   const changeYear = (next: number) => onMonthChange(inYear(month, next, currentMonth));

   return (
      <section aria-labelledby="bill-history" className="space-y-4">
         <div className="rounded-lg border p-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
               <h2 id="bill-history" className="text-sm font-medium">
                  {t('billHistory')}
               </h2>
               <div className="ml-auto flex items-center gap-1">
                  <Button
                     size="icon"
                     variant="ghost"
                     className="size-7"
                     aria-label={t('previousYear')}
                     onClick={() => changeYear(year - 1)}
                  >
                     <ChevronLeft className="size-4" />
                  </Button>
                  <span className="text-sm font-medium tabular-nums" aria-live="polite">
                     {year}
                  </span>
                  <Button
                     size="icon"
                     variant="ghost"
                     className="size-7"
                     aria-label={t('nextYear')}
                     disabled={year >= Number(currentMonth.slice(0, 4)) + YEARS_AROUND}
                     onClick={() => changeYear(year + 1)}
                  >
                     <ChevronRight className="size-4" />
                  </Button>
               </div>
               <span className="text-sm text-muted-foreground tabular-nums">
                  {t('total')}{' '}
                  {isReady ? formatVnd(totals.reduce((sum, total) => sum + total, 0)) : '…'}
               </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1 sm:grid-cols-6 xl:grid-cols-12">
               {months.map((entry, index) => (
                  <Button
                     key={entry}
                     variant={entry === month ? 'secondary' : 'ghost'}
                     aria-pressed={entry === month}
                     aria-label={`${formatMonth(entry)}: ${formatVnd(totals[index])}`}
                     className="h-auto flex-col gap-0.5 px-1 py-1.5"
                     onClick={() => onMonthChange(entry)}
                  >
                     <span className="text-xs">{formatShortMonthName(index)}</span>
                     <span className="text-xs font-normal text-muted-foreground tabular-nums">
                        {totals[index] > 0 ? formatCompactVnd(totals[index]) : '—'}
                     </span>
                  </Button>
               ))}
            </div>
         </div>
         {isReady ? (
            <MonthBills
               section={monthSection(month, bills, currentMonth)}
               rates={data.rates}
               showProject={!projectId}
               actions={actions}
            />
         ) : error ? (
            <QueryErrorState
               subject={tCatalog('subject.costs')}
               error={error}
               compact
               onRetry={() => void refetch()}
            />
         ) : (
            <Skeleton className="h-40" role="status" aria-label={t('loadingCosts')} />
         )}
      </section>
   );
}
