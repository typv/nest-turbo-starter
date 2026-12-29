'use client';

import * as React from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import {
   Command,
   CommandEmpty,
   CommandGroup,
   CommandInput,
   CommandItem,
   CommandList,
} from '@/components/ui/command';
import { useReviewsFilterStore } from '@/store/reviews-filter-store';
import { ReviewStatus } from '@/types/review';
import { Check, ChevronRight, GitPullRequest, ListFilter } from 'lucide-react';
import { PrIcon } from './review-shared';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

const STATUS_OPTIONS: { id: ReviewStatus; labelKey: MessageKey<'workspace'> }[] = [
   { id: 'open', labelKey: 'open' },
   { id: 'merged', labelKey: 'merged' },
   { id: 'closed', labelKey: 'closed' },
];

export function ReviewFilter() {
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const [open, setOpen] = React.useState(false);
   const [activeSection, setActiveSection] = React.useState<'status' | 'author' | null>(null);
   const { statuses, toggleStatus, clearFilters, getActiveCount } = useReviewsFilterStore();
   const count = getActiveCount();

   return (
      <Popover
         open={open}
         onOpenChange={(next) => {
            setOpen(next);
            if (!next) setActiveSection(null);
         }}
      >
         <PopoverTrigger asChild>
            <Button size="xs" variant="ghost" className="relative">
               <ListFilter className="size-4" />
               {count > 0 && (
                  <span className="absolute -top-1 -right-1 size-3.5 rounded-full bg-primary text-primary-foreground text-[9px] inline-flex items-center justify-center font-medium">
                     {count}
                  </span>
               )}
            </Button>
         </PopoverTrigger>
         <PopoverContent align="end" className="w-56 p-0">
            <Command>
               <CommandInput placeholder={activeSection ? t('filter') : t('addFilter')} />
               <CommandList>
                  <CommandEmpty>{t('noResults')}</CommandEmpty>
                  {!activeSection && (
                     <CommandGroup>
                        <CommandItem onSelect={() => setActiveSection('status')}>
                           <GitPullRequest className="size-4 text-muted-foreground" />
                           {tCommon('status')}
                           <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
                        </CommandItem>
                        {count > 0 && (
                           <CommandItem
                              onSelect={() => clearFilters()}
                              className="text-destructive font-medium"
                           >
                              {tCommon('clearAllFilters')}
                           </CommandItem>
                        )}
                     </CommandGroup>
                  )}

                  {activeSection === 'status' && (
                     <CommandGroup>
                        {STATUS_OPTIONS.map((opt) => (
                           <CommandItem key={opt.id} onSelect={() => toggleStatus(opt.id)}>
                              <PrIcon status={opt.id} />
                              <span>{t(opt.labelKey)}</span>
                              {statuses.includes(opt.id) && <Check className="ml-auto size-3.5" />}
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  )}
               </CommandList>
            </Command>
         </PopoverContent>
      </Popover>
   );
}
