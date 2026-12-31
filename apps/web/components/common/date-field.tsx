'use client';

import { useId, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Calendar as CalendarIcon } from 'lucide-react';
import { type CaptionProps, useNavigation } from 'react-day-picker';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useFormatters } from '@/i18n/use-formatters';
import { cn } from '@/lib/utils';
import { MonthSelect } from './costs/month-select';

interface DateFieldProps {
   id?: string;
   /** Names the field for screen readers, which also hear the chosen date. */
   label: string;
   /** YYYY-MM-DD, or empty when no date is chosen. */
   value: string;
   onChange: (date: string) => void;
   /** The month the calendar opens on while no date is chosen; this month unless given. */
   openOn?: Date;
   /** Later days cannot be chosen. */
   max?: Date;
   /** Leaves out the button that empties the field. */
   required?: boolean;
   disabled?: boolean;
   invalid?: boolean;
   describedBy?: string;
   className?: string;
}

/** Jumps to any month, so a date years away does not take a click per month. */
function MonthCaption({ displayMonth, id }: CaptionProps) {
   const { goToMonth } = useNavigation();
   const monthId = useId();
   const t = useTranslations('common');

   return (
      <div id={id}>
         <MonthSelect
            id={monthId}
            label={t('shownMonth')}
            value={format(displayMonth, 'yyyy-MM')}
            onChange={(month) => goToMonth(parseISO(`${month}-01`))}
         />
      </div>
   );
}

/** A date chosen from the calendar of the app instead of the one of the browser. */
export function DateField({
   id,
   label,
   value,
   onChange,
   openOn,
   max,
   required = false,
   disabled,
   invalid,
   describedBy,
   className,
}: DateFieldProps) {
   const { formatDate } = useFormatters();
   const t = useTranslations('common');
   const [open, setOpen] = useState(false);
   const selected = value ? parseISO(value) : undefined;
   const text = selected ? formatDate(selected, 'MMM d, yyyy') : t('chooseDate');

   const choose = (date: string) => {
      onChange(date);
      setOpen(false);
   };

   return (
      // Modal, because a dialog around it would otherwise block scrolling inside.
      <Popover modal open={open} onOpenChange={setOpen}>
         <PopoverTrigger asChild>
            <Button
               id={id}
               type="button"
               variant="outline"
               disabled={disabled}
               aria-label={t('labelValue', { label, value: text })}
               aria-invalid={invalid}
               aria-describedby={describedBy}
               className={cn(
                  'w-full min-w-0 justify-start bg-transparent px-3 font-normal',
                  !selected && 'text-muted-foreground',
                  className
               )}
            >
               <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
               <span className="truncate">{text}</span>
            </Button>
         </PopoverTrigger>
         <PopoverContent className="w-auto p-0" align="start">
            <Calendar
               mode="single"
               required
               selected={selected}
               defaultMonth={selected ?? openOn}
               onSelect={(day: Date | undefined) => day && choose(format(day, 'yyyy-MM-dd'))}
               disabled={max && { after: max }}
               components={{ Caption: MonthCaption }}
               initialFocus
            />
            {!required && selected && (
               <div className="border-t p-1">
                  <Button
                     type="button"
                     variant="ghost"
                     size="sm"
                     className="w-full"
                     onClick={() => choose('')}
                  >
                     {t('clearDate')}
                  </Button>
               </div>
            )}
         </PopoverContent>
      </Popover>
   );
}
