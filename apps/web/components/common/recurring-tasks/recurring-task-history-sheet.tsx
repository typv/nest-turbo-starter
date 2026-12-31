'use client';

import { History, Loader2 } from 'lucide-react';
import { useTranslations } from 'use-intl';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import {
   Sheet,
   SheetContent,
   SheetDescription,
   SheetHeader,
   SheetTitle,
   SheetTrigger,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useRecurringTaskHistory } from '@/hooks/queries/use-recurring-tasks-query';
import type { RecurringTask } from '@/services/recurring-tasks.service';
import { PeriodCheck } from './period-check';

function HistoryList({ task }: { task: RecurringTask }) {
   const t = useTranslations('recurringTasks');
   const { data, error, isPending, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
      useRecurringTaskHistory(task.id);

   if (isPending) {
      return <Skeleton className="h-24" role="status" aria-label={t('loadingHistory')} />;
   }
   if (!data) {
      return (
         <QueryErrorState
            compact
            subject={t('historySubject')}
            error={error}
            onRetry={() => void refetch()}
         />
      );
   }
   return (
      <div className="space-y-3">
         <ul className="divide-y rounded-lg border">
            {data.pages
               .flatMap(({ items }) => items)
               .map((state) => (
                  <li key={state.period} className="px-3 py-2.5">
                     <PeriodCheck task={task} state={state} />
                  </li>
               ))}
         </ul>
         {hasNextPage && (
            <Button
               size="sm"
               variant="outline"
               className="w-full"
               disabled={isFetchingNextPage}
               onClick={() => void fetchNextPage()}
            >
               {isFetchingNextPage && <Loader2 className="size-3.5 animate-spin" />}
               {t('showEarlier')}
            </Button>
         )}
      </div>
   );
}

/** Every period of a task, newest first. */
export function RecurringTaskHistorySheet({ task }: { task: RecurringTask }) {
   const t = useTranslations('recurringTasks');

   return (
      <Sheet>
         <SheetTrigger asChild>
            <Button
               variant="ghost"
               size="icon"
               className="size-7 shrink-0"
               aria-label={t('historyOf', { name: task.name })}
               title={t('history')}
            >
               <History className="size-4" />
            </Button>
         </SheetTrigger>
         <SheetContent className="w-full overflow-y-auto sm:max-w-md">
            <SheetHeader className="min-w-0 pr-12">
               <SheetTitle className="break-words">
                  {t('historyTitle', { name: task.name })}
               </SheetTitle>
               <SheetDescription>{t('historyDescription')}</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">
               <HistoryList task={task} />
            </div>
         </SheetContent>
      </Sheet>
   );
}
