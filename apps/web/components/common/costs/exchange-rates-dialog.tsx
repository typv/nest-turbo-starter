'use client';

import { type FormEvent, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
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
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { useRemoveExchangeRate, useSetExchangeRate } from '@/hooks/queries/use-costs-query';
import { parseRate, rateAt, rateImpact } from '@/lib/exchange-rates';
import type { CostPriceScope, ExchangeRate } from '@/services/costs.service';
import { MonthSelect } from './month-select';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';

/** Says which months get a new amount, and whether past ones are among them. */
function useImpactText(rates: ExchangeRate[], currentMonth: string) {
   const { formatMonth } = useCostFormatters();
   const t = useTranslations('workspace');

   return (month: string, scope: CostPriceScope) => {
      const { from, to } = rateImpact(rates, month, scope);
      if (!from && !to) return t('rateAppliesToEveryMonth');
      const changes =
         from && to
            ? from === to
               ? t('rateChangesOnly', { month: formatMonth(from) })
               : t('rateChangesBetween', { from: formatMonth(from), to: formatMonth(to) })
            : from
              ? t('rateChangesFrom', { month: formatMonth(from) })
              : t('rateChangesUpTo', { month: formatMonth(to!) });
      return !from || from < currentMonth ? `${changes} ${t('rateChangesPast')}` : changes;
   };
}

interface ExchangeRatesDialogProps {
   workspaceId: string;
   rates: ExchangeRate[];
   currentMonth: string;
   onClose: () => void;
}

/** Mounted only while open, so its fields always start from the initial values. */
export function ExchangeRatesDialog({
   workspaceId,
   rates,
   currentMonth,
   onClose,
}: ExchangeRatesDialogProps) {
   const { formatMonth, formatVnd } = useCostFormatters();
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const setExchangeRate = useSetExchangeRate();
   const removeRate = useRemoveExchangeRate();
   const isPending = setExchangeRate.isPending || removeRate.isPending;
   const [month, setMonth] = useState(currentMonth);
   const [text, setText] = useState(() => String(rateAt(rates, currentMonth) ?? ''));
   const [scope, setScope] = useState<CostPriceScope>('onward');
   const [removing, setRemoving] = useState<string | null>(null);
   const impactText = useImpactText(rates, currentMonth);

   const rate = parseRate(text);
   const isInvalid = text.trim() !== '' && rate === null;

   const handleMonthChange = (value: string) => {
      setMonth(value);
      setText(String(rateAt(rates, value) ?? text));
   };
   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (rate === null || isPending) return;
      setExchangeRate.mutate({ workspaceId, month, rate, scope }, { onSuccess: onClose });
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
            <form onSubmit={handleSubmit} className="space-y-4">
               <DialogHeader>
                  <DialogTitle>{t('exchangeRates')}</DialogTitle>
                  <DialogDescription>{t('exchangeRatesDescription')}</DialogDescription>
               </DialogHeader>
               <div className="space-y-2">
                  <Label htmlFor="rate-month">{t('month')}</Label>
                  <MonthSelect
                     id="rate-month"
                     label={t('month')}
                     value={month}
                     onChange={handleMonthChange}
                     disabled={isPending}
                  />
               </div>
               <div className="space-y-2">
                  <Label htmlFor="rate-value">{t('exchangeRateVndPerUsd')}</Label>
                  <Input
                     id="rate-value"
                     inputMode="decimal"
                     autoComplete="off"
                     value={text}
                     onChange={(event) => setText(event.target.value)}
                     placeholder="26000"
                     aria-invalid={isInvalid}
                     aria-describedby="rate-value-hint"
                     disabled={isPending}
                  />
                  <p
                     id="rate-value-hint"
                     aria-live="polite"
                     className={
                        isInvalid ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'
                     }
                  >
                     {isInvalid
                        ? t('rateIsInvalid')
                        : rate === null
                          ? t('enterTheNumberWithoutThousands')
                          : t('oneUsdIs', { rate: formatVnd(rate) })}
                  </p>
               </div>
               {rates.length > 0 && (
                  <div className="space-y-2">
                     <Label htmlFor="rate-scope">{t('appliesTo')}</Label>
                     <Select
                        value={scope}
                        onValueChange={(value) => setScope(value as CostPriceScope)}
                        disabled={isPending}
                     >
                        <SelectTrigger id="rate-scope" aria-describedby="rate-impact">
                           <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                           <SelectItem value="onward">{t('fromThisMonthOn')}</SelectItem>
                           <SelectItem value="month">{t('thisMonthOnly')}</SelectItem>
                        </SelectContent>
                     </Select>
                  </div>
               )}
               <p id="rate-impact" aria-live="polite" className="text-xs text-muted-foreground">
                  {impactText(month, scope)} {t('ownRatesStay')}
               </p>
               {rates.length > 0 && (
                  <div className="space-y-2">
                     <h3 className="text-sm font-medium">{t('rateHistory')}</h3>
                     <ul className="max-h-40 divide-y overflow-y-auto rounded-md border text-sm">
                        {rates.map((entry) => (
                           <li key={entry.month} className="flex items-center gap-2 px-3 py-1.5">
                              <span className="text-muted-foreground">
                                 {t('fromMonth', { month: formatMonth(entry.month) })}
                              </span>
                              <span className="ml-auto tabular-nums">{formatVnd(entry.rate)}</span>
                              <Button
                                 type="button"
                                 variant="ghost"
                                 size="icon"
                                 className="size-7 text-muted-foreground hover:text-destructive"
                                 aria-label={t('removeRateFromMonth', {
                                    month: formatMonth(entry.month),
                                 })}
                                 disabled={isPending || rates.length === 1}
                                 onClick={() => setRemoving(entry.month)}
                              >
                                 <Trash2 className="size-3.5" />
                              </Button>
                           </li>
                        ))}
                     </ul>
                  </div>
               )}
               <DialogFooter>
                  <Button type="button" variant="ghost" onClick={onClose}>
                     {tCommon('cancel')}
                  </Button>
                  <Button type="submit" disabled={rate === null || isPending}>
                     {setExchangeRate.isPending && <Loader2 className="size-3.5 animate-spin" />}
                     {tCommon('save')}
                  </Button>
               </DialogFooter>
            </form>
            {removing && (
               <AlertDialog open onOpenChange={(open) => !open && setRemoving(null)}>
                  <AlertDialogContent>
                     <AlertDialogHeader>
                        <AlertDialogTitle>
                           {t('removeRateFromMonth', { month: formatMonth(removing) })}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                           {impactText(removing, 'onward')} {t('ownRatesStay')}
                        </AlertDialogDescription>
                     </AlertDialogHeader>
                     <AlertDialogFooter>
                        <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                           onClick={() => removeRate.mutate({ month: removing, workspaceId })}
                        >
                           {tCommon('delete')}
                        </AlertDialogAction>
                     </AlertDialogFooter>
                  </AlertDialogContent>
               </AlertDialog>
            )}
         </DialogContent>
      </Dialog>
   );
}
