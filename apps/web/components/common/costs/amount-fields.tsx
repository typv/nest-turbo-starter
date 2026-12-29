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
import { type AmountDraft, formatVnd, parseAmount, toVnd } from '@/lib/cost-report';
import type { CostAmount, CostCurrency } from '@/services/costs.service';

export const EMPTY_AMOUNT: AmountDraft = { amount: '', currency: 'VND', exchangeRate: '' };

export function toAmountDraft({ amount, currency, exchangeRate }: CostAmount): AmountDraft {
   return {
      amount: String(amount),
      currency,
      exchangeRate: currency === 'USD' ? String(exchangeRate) : '',
   };
}

interface AmountFieldsProps {
   draft: AmountDraft;
   onChange: (draft: AmountDraft) => void;
   disabled?: boolean;
}

export function AmountFields({ draft, onChange, disabled }: AmountFieldsProps) {
   const value = parseAmount(draft);
   const isUsd = draft.currency === 'USD';
   const isFilled = draft.amount.trim() !== '' && (!isUsd || draft.exchangeRate.trim() !== '');
   const isInvalid = isFilled && !value;

   return (
      <div className="space-y-2">
         <div className="grid grid-cols-[1fr_6rem] gap-2">
            <div className="space-y-2">
               <Label htmlFor="cost-amount">Số tiền</Label>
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
               <Label htmlFor="cost-currency">Loại tiền</Label>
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
                     <SelectItem value="VND">VND</SelectItem>
                     <SelectItem value="USD">USD</SelectItem>
                  </SelectContent>
               </Select>
            </div>
         </div>
         {isUsd && (
            <div className="space-y-2">
               <Label htmlFor="cost-exchange-rate">Tỷ giá (VND cho 1 USD)</Label>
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
               ? 'Chỉ nhập chữ số, dùng dấu chấm cho phần lẻ (tối đa 2 số), không quá 1.000 tỷ đồng.'
               : value
                 ? `= ${formatVnd(toVnd(value))}`
                 : 'Nhập số liền, không cần dấu phân cách hàng nghìn.'}
         </p>
      </div>
   );
}
