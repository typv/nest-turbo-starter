'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { type AmountDraft, parseAmount, toVnd } from '@/lib/cost-report';
import { rateAt } from '@/lib/exchange-rates';
import type { CostAmount, CostCurrency, ExchangeRate } from '@/services/costs.service';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';

/** A new USD amount follows the workspace as soon as it has a rate. */
export function emptyAmount(rates: ExchangeRate[]): AmountDraft {
   return {
      amount: '',
      currency: 'VND',
      exchangeRate: '',
      followsWorkspace: rates.length > 0,
   };
}

export function toAmountDraft(
   { amount, currency, exchangeRate }: CostAmount,
   rates: ExchangeRate[]
): AmountDraft {
   return {
      ...emptyAmount(rates),

      amount: String(amount),
      currency,
      ...(currency === 'USD' && {
         exchangeRate: exchangeRate === null ? '' : String(exchangeRate),
         followsWorkspace: exchangeRate === null,
      }),
   };
}

interface AmountFieldsProps {
   draft: AmountDraft;
   onChange: (draft: AmountDraft) => void;
   /** Month in which the amount starts, for its rate. */
   month: string;
   rates: ExchangeRate[];
   disabled?: boolean;
}

export function AmountFields({ draft, onChange, month, rates, disabled }: AmountFieldsProps) {
   const { formatMonth, formatVnd } = useCostFormatters();
   const t = useTranslations('workspace');

   const value = parseAmount(draft, month, rates);
   const isUsd = draft.currency === 'USD';
   const needsRate = isUsd && !draft.followsWorkspace;
   const isFilled = draft.amount.trim() !== '' && (!needsRate || draft.exchangeRate.trim() !== '');
   const workspaceRate = isUsd && draft.followsWorkspace ? rateAt(rates, month) : null;
   const isInvalid = isFilled && !value;

   return (
      <div className="space-y-2">
         <div className="grid grid-cols-[1fr_6rem] gap-2">
            <div className="space-y-2">
               <Label htmlFor="cost-amount">{t('amount')}</Label>
               <Input
                  id="cost-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  value={draft.amount}
                  onChange={(event) => onChange({ ...draft, amount: event.target.value })}
                  placeholder={isUsd ? '12.50' : '200000'}
                  aria-invalid={isInvalid}
                  aria-describedby="cost-amount-hint"
                  disabled={disabled}
               />
            </div>
            <div className="space-y-2">
               <Label htmlFor="cost-currency">{t('currency')}</Label>
               <Select
                  value={draft.currency}
                  onValueChange={(currency) =>
                     onChange({ ...draft, currency: currency as CostCurrency })
                  }
                  disabled={disabled}
               >
                  <SelectTrigger id="cost-currency">
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="VND">{t('vnd')}</SelectItem>
                     <SelectItem value="USD">{t('usd')}</SelectItem>
                  </SelectContent>
               </Select>
            </div>
         </div>
         {isUsd && rates.length > 0 && (
            <div className="space-y-2">
               <Label htmlFor="cost-rate-source">{t('exchangeRate')}</Label>
               <Select
                  value={draft.followsWorkspace ? 'workspace' : 'own'}
                  onValueChange={(source) =>
                     onChange({ ...draft, followsWorkspace: source === 'workspace' })
                  }
                  disabled={disabled}
               >
                  <SelectTrigger id="cost-rate-source">
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="workspace">{t('workspaceRate')}</SelectItem>
                     <SelectItem value="own">{t('ownRate')}</SelectItem>
                  </SelectContent>
               </Select>
               {workspaceRate !== null && (
                  <p className="text-xs text-muted-foreground">
                     {t('workspaceRateInMonth', {
                        month: formatMonth(month),
                        rate: formatVnd(workspaceRate),
                     })}
                  </p>
               )}
            </div>
         )}
         {needsRate && (
            <div className="space-y-2">
               <Label htmlFor="cost-exchange-rate">{t('exchangeRateVndPerUsd')}</Label>
               <Input
                  id="cost-exchange-rate"
                  inputMode="decimal"
                  autoComplete="off"
                  value={draft.exchangeRate}
                  onChange={(event) => onChange({ ...draft, exchangeRate: event.target.value })}
                  placeholder="26000"
                  aria-invalid={isInvalid}
                  aria-describedby="cost-amount-hint"
                  disabled={disabled}
               />
            </div>
         )}
         <p
            id="cost-amount-hint"
            aria-live="polite"
            className={isInvalid ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}
         >
            {isInvalid
               ? t('useDigitsOnlyWithA')
               : value
                 ? `= ${formatVnd(toVnd(value, month, rates))}`
                 : t('enterTheNumberWithoutThousands')}
         </p>
      </div>
   );
}
