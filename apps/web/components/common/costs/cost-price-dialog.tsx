'use client';

import { type FormEvent, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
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
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { useRemoveCostPrice, useSetCostPrice } from '@/hooks/queries/use-costs-query';
import { nextPriceMonth, parseAmount, priceInEffect, toVnd } from '@/lib/cost-report';
import type { CostItem, CostPriceScope, ExchangeRate } from '@/services/costs.service';
import { AmountFields, toAmountDraft } from './amount-fields';
import { MonthSelect } from './month-select';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';

function PriceHistory({
   item,
   rates,
   disabled,
}: {
   item: CostItem;
   rates: ExchangeRate[];
   disabled: boolean;
}) {
   const { formatMonth, formatVnd, formatOriginal } = useCostFormatters();
   const t = useTranslations('workspace');

   const removePrice = useRemoveCostPrice();
   /** Without its first price, a cost must not start after its last month. */
   const canRemove = (index: number) => {
      const start = item.prices[index === 0 ? 1 : 0]?.month;
      return Boolean(start) && (!item.endMonth || start <= item.endMonth);
   };
   return (
      <div className="space-y-2">
         <h3 className="text-sm font-medium">{t('priceHistory')}</h3>
         <ul className="max-h-40 divide-y overflow-y-auto rounded-md border text-sm">
            {item.prices.map((price, index) => (
               <li key={price.month} className="flex items-center gap-2 px-3 py-1.5">
                  <span className="text-muted-foreground">
                     {t('fromMonth', { month: formatMonth(price.month) })}
                  </span>
                  <span className="ml-auto text-right tabular-nums">
                     {price.exchangeRate === null ? (
                        <>
                           {formatOriginal(price)}
                           <span className="text-muted-foreground"> · {t('workspaceRate')}</span>
                        </>
                     ) : (
                        formatVnd(toVnd(price, price.month, rates))
                     )}
                     {price.currency === 'USD' && price.exchangeRate !== null && (
                        <span className="text-muted-foreground"> ({formatOriginal(price)})</span>
                     )}
                  </span>
                  <Button
                     type="button"
                     variant="ghost"
                     size="icon"
                     className="size-7 text-muted-foreground hover:text-destructive"
                     aria-label={t('removePriceFromMonth', { month: formatMonth(price.month) })}
                     disabled={disabled || removePrice.isPending || !canRemove(index)}
                     onClick={() => removePrice.mutate({ id: item.id, month: price.month })}
                  >
                     <Trash2 className="size-3.5" />
                  </Button>
               </li>
            ))}
         </ul>
      </div>
   );
}

interface CostPriceDialogProps {
   item: CostItem;
   currentMonth: string;
   rates: ExchangeRate[];
   onClose: () => void;
}

/** Mounted only while open, so its fields always start from the initial values. */
export function CostPriceDialog({ item, currentMonth, rates, onClose }: CostPriceDialogProps) {
   const { formatMonth } = useCostFormatters();
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const isMonthly = item.kind === 'monthly';
   const setPrice = useSetCostPrice();
   const initialMonth = !isMonthly
      ? item.startMonth
      : item.startMonth > currentMonth
        ? item.startMonth
        : item.endMonth && item.endMonth < currentMonth
          ? item.endMonth
          : currentMonth;
   const [month, setMonth] = useState(initialMonth);
   const [scope, setScope] = useState<CostPriceScope>('onward');
   const [draft, setDraft] = useState(() =>
      toAmountDraft(priceInEffect(item, initialMonth), rates)
   );

   const amount = parseAmount(draft, month, rates);
   const next = nextPriceMonth(item, month);
   const isAfterEnd = isMonthly && item.endMonth !== null && month > item.endMonth;
   const isSingleBeforeStart = isMonthly && scope === 'month' && month < item.startMonth;
   const problem = isAfterEnd
      ? t('thisCostEndedAfterEnd', { endMonth: formatMonth(item.endMonth!) })
      : isSingleBeforeStart
        ? t('thisCostStartsInStart', { startMonth: formatMonth(item.startMonth) })
        : null;
   const hint =
      scope === 'month'
         ? t('theCurrentPriceAppliesAgain')
         : next
           ? t('appliesUntilNextWhichAlready', { next: formatMonth(next) })
           : t('earlierMonthsStayTheSame');

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (!amount || problem || setPrice.isPending) return;
      setPrice.mutate({ id: item.id, month, price: { ...amount, scope } }, { onSuccess: onClose });
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
            <form onSubmit={handleSubmit} className="space-y-4">
               <DialogHeader>
                  <DialogTitle>
                     {isMonthly ? t('changePrice') : t('changeAmountOrMonth')}
                  </DialogTitle>
                  <DialogDescription className="break-words">{item.name}</DialogDescription>
               </DialogHeader>
               <div className="space-y-2">
                  <Label htmlFor="price-month">{isMonthly ? t('month') : t('monthPaid')}</Label>
                  <MonthSelect
                     id="price-month"
                     label={isMonthly ? t('month') : t('monthPaid')}
                     value={month}
                     onChange={setMonth}
                     disabled={setPrice.isPending}
                  />
               </div>
               <AmountFields
                  draft={draft}
                  onChange={setDraft}
                  month={month}
                  rates={rates}
                  disabled={setPrice.isPending}
               />
               {isMonthly && (
                  <div className="space-y-2">
                     <Label htmlFor="price-scope">{t('appliesTo')}</Label>
                     <Select
                        value={scope}
                        onValueChange={(value) => setScope(value as CostPriceScope)}
                        disabled={setPrice.isPending}
                     >
                        <SelectTrigger id="price-scope" aria-describedby="price-scope-hint">
                           <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                           <SelectItem value="onward">{t('fromThisMonthOn')}</SelectItem>
                           <SelectItem value="month">{t('thisMonthOnly')}</SelectItem>
                        </SelectContent>
                     </Select>
                     <p
                        id="price-scope-hint"
                        aria-live="polite"
                        className={
                           problem ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'
                        }
                     >
                        {problem ?? hint}
                     </p>
                  </div>
               )}
               {isMonthly && (
                  <PriceHistory item={item} rates={rates} disabled={setPrice.isPending} />
               )}
               <DialogFooter>
                  <Button type="button" variant="ghost" onClick={onClose}>
                     {tCommon('cancel')}
                  </Button>
                  <Button
                     type="submit"
                     disabled={!amount || Boolean(problem) || setPrice.isPending}
                  >
                     {setPrice.isPending && <Loader2 className="size-3.5 animate-spin" />}
                     {tCommon('save')}
                  </Button>
               </DialogFooter>
            </form>
         </DialogContent>
      </Dialog>
   );
}
