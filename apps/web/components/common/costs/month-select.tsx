'use client';

import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';

const YEARS_AROUND = 5;
const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' });
const MONTH_NUMBERS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

interface MonthSelectProps {
   id: string;
   /** Names the pair for screen readers, e.g. "First month". */
   label: string;
   /** YYYY-MM */
   value: string;
   onChange: (month: string) => void;
   disabled?: boolean;
}

/** Two selects, because `<input type="month">` has no picker in Firefox and Safari. */
export function MonthSelect({ id, label, value, onChange, disabled }: MonthSelectProps) {
   const [year, month] = value.split('-');
   const thisYear = new Date().getFullYear();
   const years = [
      ...new Set([
         Number(year),
         ...Array.from({ length: YEARS_AROUND * 2 + 1 }, (_, i) => thisYear - YEARS_AROUND + i),
      ]),
   ].toSorted((a, b) => a - b);

   return (
      <div role="group" aria-label={label} className="grid grid-cols-2 gap-2">
         <Select
            value={month}
            onValueChange={(next) => onChange(`${year}-${next}`)}
            disabled={disabled}
         >
            <SelectTrigger id={id} aria-label={`${label}: month`}>
               <SelectValue />
            </SelectTrigger>
            <SelectContent>
               {MONTH_NUMBERS.map((number) => (
                  <SelectItem key={number} value={number}>
                     {monthName.format(new Date(2000, Number(number) - 1))}
                  </SelectItem>
               ))}
            </SelectContent>
         </Select>
         <Select
            value={year}
            onValueChange={(next) => onChange(`${next}-${month}`)}
            disabled={disabled}
         >
            <SelectTrigger aria-label={`${label}: year`}>
               <SelectValue />
            </SelectTrigger>
            <SelectContent>
               {years.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                     {option}
                  </SelectItem>
               ))}
            </SelectContent>
         </Select>
      </div>
   );
}
