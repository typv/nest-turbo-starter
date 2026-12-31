'use client';

import { useTranslations } from 'use-intl';
import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useRemoveRecurringTask } from '@/hooks/queries/use-recurring-tasks-query';
import { useReturnFocus } from '@/hooks/use-return-focus';
import type { RecurringTask } from '@/services/recurring-tasks.service';

interface DeleteRecurringTaskDialogProps {
   task: RecurringTask;
   onClose: () => void;
}

export function DeleteRecurringTaskDialog({ task, onClose }: DeleteRecurringTaskDialogProps) {
   const t = useTranslations('recurringTasks');
   const tCommon = useTranslations('common');
   const returnFocus = useReturnFocus();
   const remove = useRemoveRecurringTask();

   return (
      <AlertDialog open onOpenChange={(open) => !open && onClose()}>
         <AlertDialogContent onCloseAutoFocus={returnFocus}>
            <AlertDialogHeader>
               <AlertDialogTitle className="min-w-0 break-words">
                  {t('deleteTitle', { name: task.name })}
               </AlertDialogTitle>
               <AlertDialogDescription>{t('deleteDescription')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
               <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
               <AlertDialogAction onClick={() => remove.mutate(task.id)}>
                  {tCommon('delete')}
               </AlertDialogAction>
            </AlertDialogFooter>
         </AlertDialogContent>
      </AlertDialog>
   );
}
