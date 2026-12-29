'use client';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
   TEAM_DISPLAY_PROPERTIES,
   TeamsOrdering,
   useTeamsDisplayStore,
} from '@/store/teams-display-store';
import { ArrowUpNarrowWide, SlidersHorizontal } from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

const ORDERINGS: { value: TeamsOrdering; labelKey: MessageKey<'workspace'> }[] = [
   { value: 'name', labelKey: 'name2' },
   { value: 'members', labelKey: 'members' },
   { value: 'projects', labelKey: 'projects' },
];

/** Linear-style Display popover for the Teams page. */
export function TeamsDisplayOptions() {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const { ordering, displayProperties, setOrdering, toggleDisplayProperty } =
      useTeamsDisplayStore();

   return (
      <Popover>
         <PopoverTrigger asChild>
            <Button size="xs" variant="ghost" aria-label={t('displayOptions')}>
               <SlidersHorizontal className="size-4" />
            </Button>
         </PopoverTrigger>
         <PopoverContent align="end" className="w-80 p-3 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
               <span className="flex items-center gap-2 text-sm">
                  <ArrowUpNarrowWide className="size-4 text-muted-foreground" />
                  {tCommon('ordering')}
               </span>
               <Select
                  value={ordering}
                  onValueChange={(value) => setOrdering(value as TeamsOrdering)}
               >
                  <SelectTrigger className="h-8 w-32 text-xs">
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     {ORDERINGS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                           {t(option.labelKey)}
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
            </div>

            <div className="flex flex-col gap-2">
               <span className="text-sm text-muted-foreground">{tCommon('displayProperties')}</span>
               <div className="flex flex-wrap gap-1.5">
                  {TEAM_DISPLAY_PROPERTIES.map((property) => {
                     const enabled = displayProperties[property];
                     return (
                        <button
                           key={property}
                           type="button"
                           onClick={() => toggleDisplayProperty(property)}
                           className={cn(
                              'px-2.5 h-7 rounded-full border text-xs transition-colors',
                              enabled
                                 ? 'bg-accent text-foreground border-border'
                                 : 'border-border/60 text-muted-foreground hover:text-foreground'
                           )}
                        >
                           {tCatalog(`teamProperty.${property}`)}
                        </button>
                     );
                  })}
               </div>
            </div>
         </PopoverContent>
      </Popover>
   );
}
