'use client';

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
import { priorities, Priority } from '@/lib/priority-catalog';
import { CheckIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslations } from 'use-intl';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';

interface PrioritySelectorProps {
   priority: Priority;
   onPriorityChange?: (priorityId: string) => void;
   /** Show the priority name next to the icon (used outside dense list rows). */
   showLabel?: boolean;
}

export function PrioritySelector({
   priority,
   onPriorityChange,
   showLabel = false,
}: PrioritySelectorProps) {
   const { priorityLabel } = useCatalogLabels();
   const tCommon = useTranslations('common');

   const id = useId();
   const [open, setOpen] = useState<boolean>(false);
   const [value, setValue] = useState<string>(priority.id);

   useEffect(() => {
      setValue(priority.id);
   }, [priority.id]);

   const handlePriorityChange = (priorityId: string) => {
      setValue(priorityId);
      setOpen(false);

      if (onPriorityChange) {
         onPriorityChange(priorityId);
      }
   };

   return (
      <div>
         <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
               <Button
                  id={id}
                  className={
                     showLabel
                        ? 'flex items-center gap-1.5 h-7 px-2'
                        : 'flex items-center justify-center'
                  }
                  size={showLabel ? 'sm' : 'icon'}
                  variant="ghost"
                  role="combobox"
                  aria-expanded={open}
               >
                  {(() => {
                     const selectedItem = priorities.find((item) => item.id === value);
                     if (selectedItem) {
                        const Icon = selectedItem.icon;
                        return (
                           <>
                              <Icon className="text-muted-foreground size-4" />
                              {showLabel && (
                                 <span className="text-xs">{priorityLabel(selectedItem)}</span>
                              )}
                           </>
                        );
                     }
                     return null;
                  })()}
               </Button>
            </PopoverTrigger>
            <PopoverContent className="border-input w-48 p-0" align="start">
               <Command>
                  <CommandInput placeholder={tCommon('setPriority')} />
                  <CommandList>
                     <CommandEmpty>{tCommon('noPriorityFound')}</CommandEmpty>
                     <CommandGroup>
                        {priorities.map((item) => (
                           <CommandItem
                              key={item.id}
                              value={item.id}
                              onSelect={handlePriorityChange}
                              className="flex items-center justify-between"
                           >
                              <div className="flex items-center gap-2">
                                 <item.icon className="text-muted-foreground size-4" />
                                 <span className="text-xs">{priorityLabel(item)}</span>
                              </div>
                              {value === item.id && <CheckIcon size={14} className="ml-auto" />}
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  </CommandList>
               </Command>
            </PopoverContent>
         </Popover>
      </div>
   );
}
