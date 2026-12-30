'use client';

import { type FormEvent, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { DateField } from '@/components/common/date-field';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCreateTarget, useUpdateTarget } from '@/hooks/queries/use-targets-query';
import { useReturnFocus } from '@/hooks/use-return-focus';
import { parseWholeAmount } from '@/lib/target-progress';
import type { Target } from '@/services/targets.service';
import { WholeAmountField } from './whole-amount-field';

interface TargetFormDialogProps {
   workspaceId: string;
   /** Edits this target instead of creating one. */
   target?: Target;
   onClose: () => void;
}

/** Mounted only while open, so its fields always start from the initial values. */
export function TargetFormDialog({ workspaceId, target, onClose }: TargetFormDialogProps) {
   const t = useTranslations('targets');
   const returnFocus = useReturnFocus();
   const tCommon = useTranslations('common');
   const create = useCreateTarget(workspaceId);
   const update = useUpdateTarget();
   const isPending = create.isPending || update.isPending;

   const [label, setLabel] = useState(target?.label ?? '');
   const [value, setValue] = useState(target ? String(target.targetValue) : '');
   const [unit, setUnit] = useState(target?.unit ?? '');
   const [dueDate, setDueDate] = useState(target?.dueDate ?? '');
   const targetValue = parseWholeAmount(value);
   const canSubmit = Boolean(label.trim() && unit.trim() && targetValue && !isPending);

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (!canSubmit || !targetValue) return;
      const details = {
         label: label.trim(),
         unit: unit.trim(),
         targetValue,
         dueDate: dueDate || null,
      };
      if (target) update.mutate({ id: target.id, details }, { onSuccess: onClose });
      else create.mutate(details, { onSuccess: onClose });
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent
            className="max-h-[90svh] overflow-y-auto sm:max-w-md"
            onCloseAutoFocus={returnFocus}
         >
            <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
               <DialogHeader>
                  <DialogTitle>{target ? t('editTarget') : t('newTarget')}</DialogTitle>
                  <DialogDescription>{t('formDescription')}</DialogDescription>
               </DialogHeader>
               <div className="space-y-2">
                  <Label htmlFor="target-label">{t('name')}</Label>
                  <Input
                     id="target-label"
                     value={label}
                     onChange={(event) => setLabel(event.target.value)}
                     placeholder={t('namePlaceholder')}
                     maxLength={80}
                     disabled={isPending}
                  />
               </div>
               <div className="grid grid-cols-[1fr_7rem] items-start gap-2">
                  <WholeAmountField
                     id="target-value"
                     label={t('targetValue')}
                     value={value}
                     unit={unit.trim()}
                     onChange={setValue}
                     disabled={isPending}
                  />
                  <div className="space-y-2">
                     <Label htmlFor="target-unit">{t('unit')}</Label>
                     <Input
                        id="target-unit"
                        value={unit}
                        onChange={(event) => setUnit(event.target.value)}
                        placeholder={t('unitPlaceholder')}
                        maxLength={24}
                        disabled={isPending}
                     />
                  </div>
               </div>
               <div className="space-y-2">
                  <Label htmlFor="target-due-date">{t('dueDateOptional')}</Label>
                  <DateField
                     id="target-due-date"
                     label={t('dueDateOptional')}
                     value={dueDate}
                     onChange={setDueDate}
                     disabled={isPending}
                  />
               </div>
               <DialogFooter>
                  <Button type="button" variant="ghost" onClick={onClose}>
                     {tCommon('cancel')}
                  </Button>
                  <Button type="submit" disabled={!canSubmit}>
                     {isPending && <Loader2 className="size-3.5 animate-spin" />}
                     {tCommon('save')}
                  </Button>
               </DialogFooter>
            </form>
         </DialogContent>
      </Dialog>
   );
}
