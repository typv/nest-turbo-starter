'use client';

import { useState } from 'react';
import { ChevronRight, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { RecurringTask } from '@/services/recurring-tasks.service';
import { PeriodCheck } from './period-check';
import { RecurringNotifications } from './recurring-notifications';
import { RecurringTaskHistorySheet } from './recurring-task-history-sheet';

interface RecurringTaskRowProps {
   task: RecurringTask;
   timezone: string;
   canManage: boolean;
   onEdit: () => void;
   onDelete: () => void;
}

function TaskMenu({
   task,
   onEdit,
   onDelete,
}: Pick<RecurringTaskRowProps, 'task' | 'onEdit' | 'onDelete'>) {
   const t = useTranslations('recurringTasks');
   const tCommon = useTranslations('common');

   // Non-modal: a modal menu that opens a dialog leaves the page unclickable.
   return (
      <DropdownMenu modal={false}>
         <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7 shrink-0">
               <MoreHorizontal className="size-4" />
               <span className="sr-only">{t('actionsFor', { name: task.name })}</span>
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
               <Pencil className="size-4" />
               {tCommon('edit')}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
               <Trash2 className="size-4" />
               {tCommon('delete')}
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}

export function RecurringTaskRow({
   task,
   timezone,
   canManage,
   onEdit,
   onDelete,
}: RecurringTaskRowProps) {
   const t = useTranslations('recurringTasks');
   const [isLateOpen, setIsLateOpen] = useState(false);

   return (
      <li className="space-y-3 rounded-lg border bg-container p-4">
         <div className="flex items-start gap-1">
            <div className="min-w-0 flex-1 space-y-1">
               <h3 className="text-sm font-medium break-words">{task.name}</h3>
               {task.note && (
                  <p className="text-xs break-words whitespace-pre-line text-muted-foreground">
                     {task.note}
                  </p>
               )}
            </div>
            <RecurringTaskHistorySheet task={task} />
            {canManage && <TaskMenu task={task} onEdit={onEdit} onDelete={onDelete} />}
         </div>

         <PeriodCheck task={task} state={task.current} />
         {task.upcoming && <PeriodCheck task={task} state={task.upcoming} prefix={t('upcoming')} />}

         {task.missed.length > 0 && (
            <Collapsible open={isLateOpen} onOpenChange={setIsLateOpen}>
               <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="xs" className="-ml-2 text-destructive-foreground">
                     <ChevronRight
                        className={cn('size-4 transition-transform', isLateOpen && 'rotate-90')}
                     />
                     {t('late', { count: task.missed.length })}
                  </Button>
               </CollapsibleTrigger>
               <CollapsibleContent className="pt-2">
                  <ul className="divide-y rounded-lg border">
                     {task.missed.map((state) => (
                        <li key={state.period} className="px-3 py-2.5">
                           <PeriodCheck task={task} state={state} />
                        </li>
                     ))}
                  </ul>
               </CollapsibleContent>
            </Collapsible>
         )}

         {task.notifications && (
            <RecurringNotifications
               task={task}
               notifications={task.notifications}
               timezone={timezone}
            />
         )}
      </li>
   );
}
