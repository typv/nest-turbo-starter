'use client';

import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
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
import { matchesSearch } from '@/lib/search-text';
import { cn } from '@/lib/utils';

interface ProjectComboboxProps {
   id?: string;
   /** For a list without a visible label. */
   label?: string;
   value: string;
   options: { value: string; label: string }[];
   placeholder?: string;
   disabled?: boolean;
   className?: string;
   onChange: (value: string) => void;
}

export function ProjectCombobox({
   id,
   label,
   value,
   options,
   placeholder,
   disabled,
   className,
   onChange,
}: ProjectComboboxProps) {
   const t = useTranslations('projects');
   const [isOpen, setIsOpen] = useState(false);
   const selected = options.find((option) => option.value === value);

   // Modal: otherwise the list cannot be scrolled inside a dialog.
   return (
      <Popover modal open={isOpen} onOpenChange={setIsOpen}>
         <PopoverTrigger asChild>
            <Button
               id={id}
               type="button"
               variant="outline"
               role="combobox"
               aria-label={label}
               aria-expanded={isOpen}
               disabled={disabled}
               className={cn('justify-between font-normal', className)}
            >
               <span className={cn('truncate', !selected && 'text-muted-foreground')}>
                  {selected?.label ?? placeholder}
               </span>
               <ChevronDown className="size-4 opacity-50" />
            </Button>
         </PopoverTrigger>
         <PopoverContent
            align="start"
            className="w-64 min-w-(--radix-popover-trigger-width) max-w-[calc(100vw-2rem)] p-0"
         >
            <Command
               defaultValue={value}
               filter={(_, search, keywords) =>
                  matchesSearch(keywords?.join(' ') ?? '', search) ? 1 : 0
               }
            >
               <CommandInput placeholder={t('searchProjects')} />
               <CommandList>
                  <CommandEmpty>{t('noProjectsFound')}</CommandEmpty>
                  <CommandGroup>
                     {options.map((option) => (
                        <CommandItem
                           key={option.value}
                           value={option.value}
                           keywords={[option.label]}
                           onSelect={() => {
                              onChange(option.value);
                              setIsOpen(false);
                           }}
                        >
                           <span className="min-w-0 flex-1 truncate" title={option.label}>
                              {option.label}
                           </span>
                           {option.value === value && <Check className="size-4" />}
                        </CommandItem>
                     ))}
                  </CommandGroup>
               </CommandList>
            </Command>
         </PopoverContent>
      </Popover>
   );
}
