'use client';

import { type FormEvent, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { v4 as uuidv4 } from 'uuid';
import { DateField } from '@/components/common/date-field';
import { TimeField } from '@/components/common/time-field';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { isAlreadyRecorded, useRecordTargetEntry } from '@/hooks/queries/use-targets-query';
import { useReturnFocus } from '@/hooks/use-return-focus';
import { parseWholeAmount, toLocalDateTime } from '@/lib/target-progress';
import type { Target } from '@/services/targets.service';
import { WholeAmountField } from './whole-amount-field';

const MAX_REASON_LENGTH = 280;

interface TargetEntryDialogProps {
   target: Target;
   onClose: () => void;
}

/** Mounted only while open, so every opening starts a new result. */
export function TargetEntryDialog({ target, onClose }: TargetEntryDialogProps) {
   const t = useTranslations('targets');
   const returnFocus = useReturnFocus();
   const tCommon = useTranslations('common');
   const record = useRecordTargetEntry(target.id);

   // Kept across retries: after a lost response, saving again must not count twice.
   const [id] = useState(() => uuidv4());
   const [value, setValue] = useState('');
   const [reason, setReason] = useState('');
   const [occurredAt, setOccurredAt] = useState(() => toLocalDateTime(new Date()));
   const [date, time] = occurredAt.split('T');
   const amount = parseWholeAmount(value);
   const isInFuture = occurredAt > toLocalDateTime(new Date());
   const canSubmit = Boolean(
      amount && reason.trim() && occurredAt && !isInFuture && !record.isPending
   );

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (!canSubmit || !amount) return;
      record.mutate(
         { id, amount, reason: reason.trim(), occurredAt: new Date(occurredAt).toISOString() },
         {
            onSuccess: onClose,
            onError: (error) => {
               if (isAlreadyRecorded(error)) onClose();
            },
         }
      );
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent
            className="max-h-[90svh] overflow-y-auto sm:max-w-md"
            onCloseAutoFocus={returnFocus}
         >
            <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
               <DialogHeader>
                  <DialogTitle className="leading-snug break-words">
                     {t('recordFor', { name: target.label })}
                  </DialogTitle>
                  <DialogDescription>{t('recordDescription')}</DialogDescription>
               </DialogHeader>
               <WholeAmountField
                  id="entry-amount"
                  label={t('amount', { unit: target.unit })}
                  value={value}
                  unit={target.unit}
                  onChange={setValue}
                  disabled={record.isPending}
               />
               <div className="space-y-2">
                  <Label htmlFor="entry-reason">{t('reason')}</Label>
                  <Textarea
                     id="entry-reason"
                     value={reason}
                     onChange={(event) => setReason(event.target.value)}
                     placeholder={t('reasonPlaceholder')}
                     maxLength={MAX_REASON_LENGTH}
                     aria-describedby="entry-reason-count"
                     disabled={record.isPending}
                  />
                  <p
                     id="entry-reason-count"
                     className="text-right text-xs text-muted-foreground tabular-nums"
                  >
                     {reason.length}/{MAX_REASON_LENGTH}
                  </p>
               </div>
               <div className="space-y-2">
                  <Label htmlFor="entry-time">{t('time')}</Label>
                  <div className="flex gap-2">
                     <DateField
                        id="entry-time"
                        label={t('time')}
                        value={date}
                        onChange={(next) => setOccurredAt(`${next}T${time}`)}
                        max={new Date()}
                        required
                        disabled={record.isPending}
                        className="w-auto flex-1"
                     />
                     <TimeField
                        label={t('time')}
                        value={time}
                        onChange={(next) => setOccurredAt(`${date}T${next}`)}
                        invalid={isInFuture}
                        describedBy={isInFuture ? 'entry-time-error' : undefined}
                        disabled={record.isPending}
                     />
                  </div>
                  {isInFuture && (
                     <p id="entry-time-error" role="alert" className="text-xs text-destructive">
                        {t('timeInFuture')}
                     </p>
                  )}
               </div>
               <DialogFooter>
                  <Button type="button" variant="ghost" onClick={onClose}>
                     {tCommon('cancel')}
                  </Button>
                  <Button type="submit" disabled={!canSubmit}>
                     {record.isPending && <Loader2 className="size-3.5 animate-spin" />}
                     {t('record')}
                  </Button>
               </DialogFooter>
            </form>
         </DialogContent>
      </Dialog>
   );
}
