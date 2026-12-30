'use client';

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
import { useRemoveMonitor } from '@/hooks/queries/use-monitors-query';
import { useReturnFocus } from '@/hooks/use-return-focus';
import type { Monitor } from '@/services/monitors.service';
import { useTranslations } from 'use-intl';

interface DeleteMonitorDialogProps {
   projectId: string;
   monitor: Monitor;
   onClose: () => void;
}

export function DeleteMonitorDialog({ projectId, monitor, onClose }: DeleteMonitorDialogProps) {
   const t = useTranslations('uptime');
   const tCommon = useTranslations('common');
   const returnFocus = useReturnFocus();
   const remove = useRemoveMonitor(projectId);

   return (
      <AlertDialog open onOpenChange={(open) => !open && onClose()}>
         <AlertDialogContent onCloseAutoFocus={returnFocus}>
            <AlertDialogHeader>
               <AlertDialogTitle className="break-words">
                  {t('deleteTitle', { name: monitor.name })}
               </AlertDialogTitle>
               <AlertDialogDescription>{t('deleteDescription')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
               <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
               <AlertDialogAction onClick={() => remove.mutate(monitor.id)}>
                  {tCommon('delete')}
               </AlertDialogAction>
            </AlertDialogFooter>
         </AlertDialogContent>
      </AlertDialog>
   );
}
