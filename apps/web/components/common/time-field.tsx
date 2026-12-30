'use client';

import { useTranslations } from 'use-intl';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

const numbersBelow = (count: number) =>
   Array.from({ length: count }, (_, index) => String(index).padStart(2, '0'));
const HOURS = numbersBelow(24);
const MINUTES = numbersBelow(60);

interface TimeFieldProps {
   /** Of the hour, for a visible label. */
   id?: string;
   /** Names the pair for screen readers, e.g. "New time". */
   label: string;
   /** HH:mm on a 24-hour clock, or empty when no time is chosen. */
   value: string;
   onChange: (time: string) => void;
   disabled?: boolean;
   invalid?: boolean;
   describedBy?: string;
   className?: string;
}

/** A time chosen from the lists of the app instead of the picker of the browser. */
export function TimeField({
   id,
   label,
   value,
   onChange,
   disabled,
   invalid,
   describedBy,
   className,
}: TimeFieldProps) {
   const t = useTranslations('common');
   const [hour = '', minute = ''] = value.split(':');

   const renderSelect = (
      name: string,
      selected: string,
      options: string[],
      onSelect: (option: string) => void,
      props: { id?: string; disabled?: boolean }
   ) => (
      <Select value={selected} onValueChange={onSelect} disabled={props.disabled}>
         <SelectTrigger
            id={props.id}
            aria-label={name}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className="w-18 tabular-nums"
         >
            <SelectValue placeholder="--" />
         </SelectTrigger>
         <SelectContent className="max-h-60 min-w-18">
            {options.map((option) => (
               <SelectItem key={option} value={option} className="tabular-nums">
                  {option}
               </SelectItem>
            ))}
         </SelectContent>
      </Select>
   );

   return (
      <div role="group" aria-label={label} className={cn('flex items-center gap-1', className)}>
         {renderSelect(
            t('labelHour', { label }),
            hour,
            HOURS,
            (next) => onChange(`${next}:${minute || '00'}`),
            { id, disabled }
         )}
         <span aria-hidden="true">:</span>
         {renderSelect(
            t('labelMinute', { label }),
            minute,
            MINUTES,
            (next) => onChange(`${hour}:${next}`),
            { disabled: disabled || !hour }
         )}
      </div>
   );
}
