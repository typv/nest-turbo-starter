'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import {
   Command,
   CommandEmpty,
   CommandGroup,
   CommandInput,
   CommandItem,
   CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { timeZoneOptions } from '@/lib/target-reminders';

/** So that "ho chi minh" finds Asia/Ho_Chi_Minh. */
const zoneLabel = (zone: string) => zone.replaceAll('_', ' ');

interface TimeZoneSelectProps {
   id: string;
   value: string;
   onChange: (timezone: string) => void;
   disabled?: boolean;
}

export function TimeZoneSelect({ id, value, onChange, disabled = false }: TimeZoneSelectProps) {
   const t = useTranslations('targets');
   const [isOpen, setIsOpen] = useState(false);
   const zones = useMemo(() => timeZoneOptions(value), [value]);

   // Modal: otherwise the list cannot be scrolled inside a sheet.
   return (
      <Popover modal open={isOpen} onOpenChange={(open) => setIsOpen(open && !disabled)}>
         <PopoverTrigger asChild>
            <Button
               id={id}
               type="button"
               variant="outline"
               role="combobox"
               aria-expanded={isOpen}
               // Not `disabled`, which would drop the focus that returns here after choosing.
               aria-disabled={disabled}
               className="w-full justify-between font-normal aria-disabled:opacity-50"
            >
               <span className="truncate">{zoneLabel(value)}</span>
               <ChevronsUpDown className="size-4 text-muted-foreground" />
            </Button>
         </PopoverTrigger>
         <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
            <Command>
               <CommandInput placeholder={t('searchTimeZone')} />
               <CommandList>
                  <CommandEmpty>{t('noTimeZone')}</CommandEmpty>
                  <CommandGroup>
                     {zones.map((zone) => (
                        <CommandItem
                           key={zone}
                           value={zoneLabel(zone)}
                           onSelect={() => {
                              onChange(zone);
                              setIsOpen(false);
                           }}
                        >
                           {zoneLabel(zone)}
                           {zone === value && <Check className="ml-auto size-4" />}
                        </CommandItem>
                     ))}
                  </CommandGroup>
               </CommandList>
            </Command>
         </PopoverContent>
      </Popover>
   );
}
