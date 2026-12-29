'use client';

import { useFormatter, useTranslations } from 'use-intl';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parseWholeAmount } from '@/lib/target-progress';
import { cn } from '@/lib/utils';

interface WholeAmountFieldProps {
   id: string;
   label: string;
   value: string;
   unit: string;
   onChange: (value: string) => void;
   disabled?: boolean;
}

/** Whole number input that repeats the number with separators, so zeros are easy to check. */
export function WholeAmountField({
   id,
   label,
   value,
   unit,
   onChange,
   disabled,
}: WholeAmountFieldProps) {
   const t = useTranslations('targets');
   const format = useFormatter();
   const amount = parseWholeAmount(value);
   const isInvalid = value.trim() !== '' && amount === null;
   const hint = amount === null ? t('wholeNumberHint') : `= ${format.number(amount)} ${unit}`;

   return (
      <div className="space-y-2">
         <Label htmlFor={id} className="break-words">
            {label}
         </Label>
         <Input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={isInvalid}
            aria-describedby={`${id}-hint`}
            disabled={disabled}
         />
         <p
            id={`${id}-hint`}
            aria-live="polite"
            className={cn(
               'text-xs break-words',
               isInvalid ? 'text-destructive' : 'text-muted-foreground'
            )}
         >
            {isInvalid ? t('wholeNumberError') : hint}
         </p>
      </div>
   );
}
