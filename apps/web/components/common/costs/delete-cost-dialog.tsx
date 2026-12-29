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
import { useRemoveCost } from '@/hooks/queries/use-costs-query';
import type { CostItem } from '@/services/costs.service';
import { useTranslations } from 'use-intl';

export function DeleteCostDialog({ item, onClose }: { item: CostItem; onClose: () => void }) {
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const removeCost = useRemoveCost();
   return (
      <AlertDialog open onOpenChange={(open) => !open && onClose()}>
         <AlertDialogContent>
            <AlertDialogHeader>
               <AlertDialogTitle className="break-words">
                  {t('deleteName', { name: item.name })}
               </AlertDialogTitle>
               <AlertDialogDescription>
                  {item.kind === 'monthly' ? t('deleteMonthlyCostWarning') : t('deleteCostWarning')}
               </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
               <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
               <AlertDialogAction onClick={() => removeCost.mutate(item.id)}>
                  {tCommon('delete')}
               </AlertDialogAction>
            </AlertDialogFooter>
         </AlertDialogContent>
      </AlertDialog>
   );
}
