'use client';

import { parseISO } from 'date-fns';
import { useTranslations } from 'use-intl';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useSetPeriodDone } from '@/hooks/queries/use-recurring-tasks-query';
import { useFormatters } from '@/i18n/use-formatters';
import { periodDate } from '@/lib/recurring-tasks';
import type { RecurringPeriod, RecurringTask } from '@/services/recurring-tasks.service';

interface PeriodCheckProps {
   task: Pick<RecurringTask, 'id' | 'name' | 'frequency'>;
   state: RecurringPeriod;
   /** Says which period it is when it is not the current one. */
   prefix?: string;
}

/** One period of a task: whether it is done, by whom, and the box to change that. */
export function PeriodCheck({ task, state, prefix }: PeriodCheckProps) {
   const t = useTranslations('recurringTasks');
   const { formatDate, formatDateTime } = useFormatters();
   const setDone = useSetPeriodDone(task.id, state.period);
   // Shows the choice at once; a failed request brings the saved state back.
   const isDone = setDone.isPending ? setDone.variables : state.done;

   const { kind, date } = periodDate(state.period);
   const period = {
      day: () => t('periodDay', { date: formatDate(date, 'MMM d, yyyy') }),
      month: () => t('periodMonth', { date: formatDate(date, 'MMM yyyy') }),
      year: () => t('periodYear', { date: state.period }),
   }[kind]();
   const due =
      task.frequency !== 'daily' &&
      t('due', { date: formatDate(parseISO(state.dueDate), 'MMM d, yyyy') });

   const describeDone = () =>
      state.completedBy && state.completedAt
         ? t('doneBy', {
              name: state.completedBy.name,
              time: formatDateTime(new Date(state.completedAt)),
           })
         : t('done');

   return (
      <div className="flex min-w-0 items-start gap-3">
         {/* Not disabled while saving: that would take the keyboard focus away. */}
         <Checkbox
            className="relative mt-0.5 after:absolute after:-inset-2"
            aria-label={t('markDone', { name: task.name, period })}
            aria-busy={setDone.isPending}
            checked={isDone}
            onCheckedChange={(checked) => {
               if (!setDone.isPending) setDone.mutate(checked === true);
            }}
         />
         <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="text-foreground">{[prefix, period].filter(Boolean).join(': ')}</span>
            {due && <span>{due}</span>}
            {isDone ? (
               <span className="min-w-0 break-words">{describeDone()}</span>
            ) : state.overdue ? (
               <Badge variant="destructive" className="px-1.5 py-0">
                  {t('overdue')}
               </Badge>
            ) : (
               <Badge variant="outline" className="px-1.5 py-0">
                  {t('notDone')}
               </Badge>
            )}
         </p>
      </div>
   );
}
