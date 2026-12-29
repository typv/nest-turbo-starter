'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { splitDate } from '@/lib/cost-report';
import type { CostBilling } from '@/services/costs.service';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';

/** Every month has these days, so the payment day never moves. */
const LAST_DAY_OF_EVERY_MONTH = 28;

interface DateFieldProps {
   id: string;
   label: string;
   /** YYYY-MM-DD, or empty. */
   value: string;
   onChange: (date: string) => void;
   hint: string | null;
   isInvalid?: boolean;
   disabled: boolean;
}

function DateField({ id, label, value, onChange, hint, isInvalid, disabled }: DateFieldProps) {
   return (
      <div className="space-y-2">
         <Label htmlFor={id}>{label}</Label>
         <Input
            id={id}
            type="date"
            min="2000-01-01"
            max="2099-12-31"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-describedby={`${id}-hint`}
            aria-invalid={isInvalid}
            disabled={disabled}
         />
         <p
            id={`${id}-hint`}
            aria-live="polite"
            className={cn(
               'text-xs empty:hidden',
               isInvalid ? 'text-destructive' : 'text-muted-foreground'
            )}
         >
            {hint}
         </p>
      </div>
   );
}

interface CostDateFieldsProps {
   isMonthly: boolean;
   billing: CostBilling;
   start: string;
   onStartChange: (date: string) => void;
   /** First month of a cost saved without a day. */
   monthWithoutDay: string | null;
   hasEnd: boolean;
   onHasEndChange: (hasEnd: boolean) => void;
   end: string;
   onEndChange: (date: string) => void;
   endsTooEarly: boolean;
   disabled: boolean;
}

/** When a cost starts, and when a monthly one ends. */
export function CostDateFields({
   isMonthly,
   billing,
   start,
   onStartChange,
   monthWithoutDay,
   hasEnd,
   onHasEndChange,
   end,
   onEndChange,
   endsTooEarly,
   disabled,
}: CostDateFieldsProps) {
   const { formatDate, formatMonth } = useCostFormatters();
   const t = useTranslations('workspace');
   const isPrepaid = billing === 'prepaid';

   const startHint = () => {
      if (!start) {
         return monthWithoutDay
            ? t('costDayUnknown', { month: formatMonth(monthWithoutDay) })
            : null;
      }
      if (!isMonthly || !isPrepaid) return null;
      const { day } = splitDate(start);
      return day > LAST_DAY_OF_EVERY_MONTH
         ? t('costPaidOnDayOrLast', { day })
         : t('costPaidEveryMonthOnDay', { day });
   };
   const endHint = () => {
      if (endsTooEarly) return t('cannotBeBeforeTheStart');
      if (!end) return null;
      const date = formatDate(end);
      return isPrepaid ? t('costNoPaymentsAfter', { date }) : t('costUsedThrough', { date });
   };

   return (
      <>
         <DateField
            id="cost-start"
            label={
               !isMonthly ? t('paymentDate') : isPrepaid ? t('firstPaymentDate') : t('startDate')
            }
            value={start}
            onChange={onStartChange}
            hint={startHint()}
            disabled={disabled}
         />
         {isMonthly && (
            <div className="flex items-center gap-2">
               <Checkbox
                  id="cost-has-end"
                  checked={hasEnd}
                  onCheckedChange={(checked) => onHasEndChange(checked === true)}
                  disabled={disabled}
               />
               <Label htmlFor="cost-has-end">{t('hasAnEndDate')}</Label>
            </div>
         )}
         {isMonthly && hasEnd && (
            <DateField
               id="cost-end"
               label={t('endDate')}
               value={end}
               onChange={onEndChange}
               hint={endHint()}
               isInvalid={endsTooEarly}
               disabled={disabled}
            />
         )}
      </>
   );
}
