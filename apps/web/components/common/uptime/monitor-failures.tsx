'use client';

import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Skeleton } from '@/components/ui/skeleton';
import { useMonitorFailures } from '@/hooks/queries/use-monitors-query';
import { useFormatters } from '@/i18n/use-formatters';
import { monitorErrorText } from '@/lib/monitor-status';
import { formatCallTime, formatPeriod } from '@/lib/uptime-buckets';
import { cn } from '@/lib/utils';
import type { MonitorFailure, MonitorHour, UptimeWindow } from '@/services/monitors.service';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';

const HOUR_MS = 60 * 60_000;

interface MonitorFailuresProps {
   projectId: string;
   monitorId: string;
   window: UptimeWindow;
   canManage: boolean;
}

/** Every failed call with its reason, newest first. */
export function MonitorFailures({ projectId, monitorId, window, canManage }: MonitorFailuresProps) {
   const t = useTranslations('uptime');
   const [page, setPage] = useState(1);
   const { data, error, refetch, isPlaceholderData } = useMonitorFailures(
      projectId,
      monitorId,
      window,
      page
   );

   if (!data) {
      return error ? (
         <QueryErrorState
            compact
            subject={t('failedCallsSubject')}
            error={error}
            onRetry={() => void refetch()}
         />
      ) : (
         <Skeleton className="h-24" role="status" aria-label={t('loadingDetails')} />
      );
   }
   if (data.total === 0) return null;
   const pages = Math.ceil(data.total / data.pageSize);
   // Old failures leave the window, so the last page can disappear.
   if (page > pages) setPage(pages);

   return (
      <section aria-labelledby="failed-calls" className="space-y-2">
         <h3 id="failed-calls" className="text-sm font-medium">
            {t('failedCalls')}
         </h3>
         <ul
            className={cn(
               'divide-y divide-border/60 rounded-lg border text-xs transition-opacity',
               isPlaceholderData && 'opacity-60'
            )}
         >
            {data.items.map((failure) => (
               <FailureRow key={failure.checkedAt} failure={failure} canManage={canManage} />
            ))}
         </ul>
         {pages > 1 && (
            <nav
               aria-label={t('pagesOfFailedCalls')}
               className="flex items-center justify-between gap-3"
            >
               <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
                  {t('pageOf', { page, pages })}
               </p>
               <div className="flex gap-1">
                  <Button
                     type="button"
                     variant="outline"
                     size="icon"
                     className="size-8"
                     disabled={page === 1}
                     onClick={() => setPage(page - 1)}
                     aria-label={t('newerCalls')}
                  >
                     <ChevronLeft />
                  </Button>
                  <Button
                     type="button"
                     variant="outline"
                     size="icon"
                     className="size-8"
                     disabled={page >= pages}
                     onClick={() => setPage(page + 1)}
                     aria-label={t('olderCalls')}
                  >
                     <ChevronRight />
                  </Button>
               </div>
            </nav>
         )}
      </section>
   );
}

function FailureRow({ failure, canManage }: { failure: MonitorFailure; canManage: boolean }) {
   const t = useTranslations('uptime');
   const locale = useLocale();
   const { formatDateTime } = useFormatters();
   const { checkedAt, errorCode, durationMs, detail } = failure;
   const isAnswer = errorCode.startsWith('http_');
   const summary = (
      <span className="flex flex-wrap gap-x-3 gap-y-0.5">
         <time dateTime={checkedAt} className="w-40 text-muted-foreground tabular-nums">
            {formatDateTime(new Date(checkedAt))}
         </time>
         <span className="min-w-0 flex-1 font-medium break-words">
            {monitorErrorText(errorCode, t)}
         </span>
         <span className="text-muted-foreground tabular-nums">
            {formatCallTime(durationMs, locale)}
         </span>
      </span>
   );

   if (!detail) {
      return (
         <li className="px-3 py-2">
            {summary}
            {canManage && isAnswer && (
               <p className="mt-1 text-muted-foreground">{t('emptyAnswer')}</p>
            )}
         </li>
      );
   }
   return (
      <li>
         <Collapsible className="group">
            <CollapsibleTrigger className="w-full cursor-pointer px-3 py-2 text-left outline-none hover:bg-accent/50 focus-visible:bg-accent">
               {summary}
               <span className="mt-1 flex items-center gap-2 text-muted-foreground">
                  <span className="min-w-0 flex-1 truncate font-mono group-data-[state=open]:invisible">
                     {detail}
                  </span>
                  <ChevronDown
                     className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-180"
                     aria-hidden="true"
                  />
               </span>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-1 px-3 pb-3">
               <p className="text-muted-foreground">{t(isAnswer ? 'answer' : 'systemError')}</p>
               <pre className="max-h-72 overflow-y-auto rounded-md bg-muted p-3 font-mono break-words whitespace-pre-wrap">
                  {detail}
               </pre>
            </CollapsibleContent>
         </Collapsible>
      </li>
   );
}

/** Failures from before each one was kept; only their hour is known. */
export function UndetailedFailures({ hours }: { hours: MonitorHour[] }) {
   const t = useTranslations('uptime');
   const locale = useLocale();
   const undetailed = hours.filter((hour) => hour.undetailed > 0).toReversed();
   if (undetailed.length === 0) return null;

   return (
      <section aria-labelledby="undetailed-failures" className="space-y-2">
         <h3 id="undetailed-failures" className="text-sm font-medium">
            {t('withoutDetails')}
         </h3>
         <p className="text-xs text-muted-foreground">{t('withoutDetailsHint')}</p>
         <ul className="divide-y divide-border/60 rounded-lg border text-xs">
            {undetailed.map(({ hour, undetailed: count }) => {
               const start = new Date(hour);
               return (
                  <li key={hour} className="flex justify-between gap-3 px-3 py-2">
                     <span className="text-muted-foreground tabular-nums">
                        {formatPeriod(start, new Date(start.getTime() + HOUR_MS), locale)}
                     </span>
                     <span className="font-medium">{t('failureCount', { count })}</span>
                  </li>
               );
            })}
         </ul>
      </section>
   );
}
