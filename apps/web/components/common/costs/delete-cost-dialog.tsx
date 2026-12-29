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

export function DeleteCostDialog({ item, onClose }: { item: CostItem; onClose: () => void }) {
   const removeCost = useRemoveCost();
   return (
      <AlertDialog open onOpenChange={(open) => !open && onClose()}>
         <AlertDialogContent>
            <AlertDialogHeader>
               <AlertDialogTitle className="break-words">Xoá “{item.name}”?</AlertDialogTitle>
               <AlertDialogDescription>
                  Khoản này sẽ mất khỏi mọi tháng, kể cả các tháng đã qua, và không khôi phục được.
                  {item.kind === 'monthly' && ' Nếu chỉ muốn thôi tính tiếp, hãy chọn “Ngừng”.'}
               </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
               <AlertDialogCancel>Huỷ</AlertDialogCancel>
               <AlertDialogAction onClick={() => removeCost.mutate(item.id)}>Xoá</AlertDialogAction>
            </AlertDialogFooter>
         </AlertDialogContent>
      </AlertDialog>
   );
}
