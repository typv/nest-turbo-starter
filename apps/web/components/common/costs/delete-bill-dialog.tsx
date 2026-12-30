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
import { useRemoveBill } from '@/hooks/queries/use-costs-query';
import type { CostBill } from '@/services/costs.service';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';

export function DeleteBillDialog({ bill, onClose }: { bill: CostBill; onClose: () => void }) {
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');
   const { formatMonth } = useCostFormatters();

   const removeBill = useRemoveBill();
   return (
      <AlertDialog open onOpenChange={(open) => !open && onClose()}>
         <AlertDialogContent>
            <AlertDialogHeader>
               <AlertDialogTitle className="break-words">
                  {t('deleteName', { name: bill.name })}
               </AlertDialogTitle>
               <AlertDialogDescription>
                  {t('deleteBillWarning', {
                     month: formatMonth(bill.month),
                     count: bill.files.length,
                  })}
               </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
               <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
               <AlertDialogAction onClick={() => removeBill.mutate(bill.id)}>
                  {tCommon('delete')}
               </AlertDialogAction>
            </AlertDialogFooter>
         </AlertDialogContent>
      </AlertDialog>
   );
}
