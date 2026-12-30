'use client';

import { type FormEvent, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { useCopyBills } from '@/hooks/queries/use-costs-query';
import { parseAmount, type PendingCopy, projectLabel, toVnd } from '@/lib/cost-report';
import { previousMonth } from '@/lib/exchange-rates';
import type { ExchangeRate } from '@/services/costs.service';
import { toAmountDraft } from './amount-fields';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';

interface CopyBillsDialogProps {
   workspaceId: string;
   month: string;
   source: PendingCopy;
   rates: ExchangeRate[];
   onClose: () => void;
}

/**
 * Starts from the bills of the month before; nothing counts until it is saved.
 * Notes and files stay behind, because they belong to the old bill.
 */
export function CopyBillsDialog({
   workspaceId,
   month,
   source,
   rates,
   onClose,
}: CopyBillsDialogProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');
   const { formatMonth, formatVnd } = useCostFormatters();

   const copyBills = useCopyBills();
   const isPending = copyBills.isPending;
   const [lines, setLines] = useState(() =>
      source.bills.map((bill) => ({
         id: bill.id,
         name: bill.name,
         draft: toAmountDraft(bill, rates),
         isChosen: true,
      }))
   );
   const update = (id: string, changes: Partial<(typeof lines)[number]>) =>
      setLines((current) =>
         current.map((line) => (line.id === id ? { ...line, ...changes } : line))
      );

   const chosen = lines.filter((line) => line.isChosen);
   const bills = chosen.flatMap(({ name, draft }) => {
      const amount = parseAmount(draft, month, rates);
      return amount ? [{ ...amount, name, note: null }] : [];
   });
   const canSubmit = chosen.length > 0 && bills.length === chosen.length && !isPending;
   const total = bills.reduce((sum, bill) => sum + toVnd(bill, month, rates), 0);

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (!canSubmit) return;
      copyBills.mutate(
         { workspaceId, projectId: source.project?.id ?? null, month, bills },
         { onSuccess: onClose }
      );
   };

   return (
      <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
         <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
            <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
               <DialogHeader>
                  <DialogTitle className="break-words">
                     {t('billsOfMonth', {
                        name: projectLabel(source.project, tCatalog),
                        month: formatMonth(month),
                     })}
                  </DialogTitle>
                  <DialogDescription>
                     {t('copyBillsDescription', { month: formatMonth(previousMonth(month)) })}
                  </DialogDescription>
               </DialogHeader>
               <ul className="space-y-2">
                  {lines.map(({ id, name, draft, isChosen }) => (
                     <li key={id} className="flex items-center gap-3">
                        <Checkbox
                           id={`copy-${id}`}
                           checked={isChosen}
                           onCheckedChange={(checked) => update(id, { isChosen: checked === true })}
                           disabled={isPending}
                        />
                        <Label
                           htmlFor={`copy-${id}`}
                           className="min-w-0 flex-1 font-normal"
                           title={name}
                        >
                           <span className="truncate">{name}</span>
                        </Label>
                        <Input
                           className="h-8 w-32 text-right tabular-nums"
                           inputMode="decimal"
                           autoComplete="off"
                           aria-label={t('amountOfName', { name })}
                           aria-invalid={isChosen && !parseAmount(draft, month, rates)}
                           value={draft.amount}
                           onChange={(event) =>
                              update(id, { draft: { ...draft, amount: event.target.value } })
                           }
                           disabled={isPending || !isChosen}
                        />
                        <span className="w-8 shrink-0 text-xs text-muted-foreground">
                           {draft.currency}
                        </span>
                     </li>
                  ))}
               </ul>
               <p aria-live="polite" className="flex justify-between border-t pt-3 text-sm">
                  <span className="text-muted-foreground">{t('total')}</span>
                  <span className="font-medium tabular-nums">{formatVnd(total)}</span>
               </p>
               <DialogFooter>
                  <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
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
