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
               <AlertDialogTitle className="break-words">Delete “{item.name}”?</AlertDialogTitle>
               <AlertDialogDescription>
                  This removes the cost from every month, including past ones. It cannot be undone.
                  {item.kind === 'monthly' &&
                     ' To stop counting it from now on, choose “End” instead.'}
               </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
               <AlertDialogCancel>Cancel</AlertDialogCancel>
               <AlertDialogAction onClick={() => removeCost.mutate(item.id)}>
                  Delete
               </AlertDialogAction>
            </AlertDialogFooter>
         </AlertDialogContent>
      </AlertDialog>
   );
}
