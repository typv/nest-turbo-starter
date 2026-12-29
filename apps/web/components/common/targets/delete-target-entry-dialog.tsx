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
import { useRemoveTargetEntry } from '@/hooks/queries/use-targets-query';
import { useReturnFocus } from '@/hooks/use-return-focus';

interface DeleteTargetEntryDialogProps {
   targetId: string;
   entryId: string;
   amount: string;
   onClose: () => void;
}

export function DeleteTargetEntryDialog({
   targetId,
   entryId,
   amount,
   onClose,
}: DeleteTargetEntryDialogProps) {
   const t = useTranslations('targets');
   const returnFocus = useReturnFocus();
   const tCommon = useTranslations('common');
   const removeEntry = useRemoveTargetEntry(targetId);

   return (
      <AlertDialog open onOpenChange={(open) => !open && onClose()}>
         <AlertDialogContent onCloseAutoFocus={returnFocus}>
            <AlertDialogHeader>
               <AlertDialogTitle className="break-words">
                  {t('deleteEntryTitle', { amount })}
               </AlertDialogTitle>
               <AlertDialogDescription>{t('deleteEntryDescription')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
               <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
               <AlertDialogAction onClick={() => removeEntry.mutate(entryId)}>
                  {tCommon('delete')}
               </AlertDialogAction>
            </AlertDialogFooter>
         </AlertDialogContent>
      </AlertDialog>
   );
}
