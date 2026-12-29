'use client';

import { Button } from '@/components/ui/button';
import {
   Command,
   CommandEmpty,
   CommandGroup,
   CommandInput,
   CommandItem,
   CommandList,
   CommandSeparator,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { projectHealth as allHealth } from '@/lib/project-health';
import { priorities } from '@/lib/priority-catalog';
import { useProjectsFilterStore } from '@/store/projects-filter-store';
import { useLabels } from '@/hooks/queries/use-labels-query';
import { useState } from 'react';
import {
   ArrowUpDown,
   BarChart3,
   CheckIcon,
   ChevronRight,
   HeartPulse,
   GitBranch,
   ListFilter,
   Tag,
} from 'lucide-react';
import { useTranslations } from 'use-intl';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';

type FilterType = 'health' | 'priority' | 'labels' | 'dependencies' | 'sort';

const dependencyFilters = [
   { id: 'has-dependencies', labelKey: 'projectHasDependencies' },
   { id: 'has-blocking-dependency', labelKey: 'projectHasBlockingDependency' },
   { id: 'has-blocked-by-dependency', labelKey: 'projectHasBlockedByDependency' },
   { id: 'has-violated-dependencies', labelKey: 'projectHasViolatedDependencies' },
] as const;

export function Filter() {
   const { priorityLabel } = useCatalogLabels();
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('layout');
   const tCommon = useTranslations('common');

   const [open, setOpen] = useState(false);
   const [active, setActive] = useState<FilterType | null>(null);

   const { filters, sort, toggleFilter, clearFilters, getActiveFiltersCount, setSort } =
      useProjectsFilterStore();
   const { data: labels = [] } = useLabels('project');

   return (
      <Popover open={open} onOpenChange={setOpen}>
         <PopoverTrigger asChild>
            <Button size="xs" variant="ghost" className="relative">
               <ListFilter className="size-4" />
               <span className="hidden sm:inline ml-1">{tCommon('filter')}</span>
               {getActiveFiltersCount() > 0 && (
                  <span className="absolute -top-1 -right-1 bg-primary text-primary-foreground text-[10px] rounded-full size-4 flex items-center justify-center">
                     {getActiveFiltersCount()}
                  </span>
               )}
            </Button>
         </PopoverTrigger>
         <PopoverContent className="p-0 w-64" align="start">
            {active === null ? (
               <Command>
                  <CommandList>
                     <CommandGroup>
                        <CommandItem
                           onSelect={() => setActive('health')}
                           className="flex items-center justify-between cursor-pointer"
                        >
                           <span className="flex items-center gap-2">
                              <HeartPulse className="size-4 text-muted-foreground" />
                              {tCommon('health')}
                           </span>
                           <div className="flex items-center">
                              {filters.health.length > 0 && (
                                 <span className="text-xs text-muted-foreground mr-1">
                                    {filters.health.length}
                                 </span>
                              )}
                              <ChevronRight className="size-4" />
                           </div>
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setActive('priority')}
                           className="flex items-center justify-between cursor-pointer"
                        >
                           <span className="flex items-center gap-2">
                              <BarChart3 className="size-4 text-muted-foreground" />
                              {tCommon('priority')}
                           </span>
                           <div className="flex items-center">
                              {filters.priority.length > 0 && (
                                 <span className="text-xs text-muted-foreground mr-1">
                                    {filters.priority.length}
                                 </span>
                              )}
                              <ChevronRight className="size-4" />
                           </div>
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setActive('labels')}
                           className="flex items-center justify-between cursor-pointer"
                        >
                           <span className="flex items-center gap-2">
                              <Tag className="size-4 text-muted-foreground" />
                              {tCommon('labels')}
                           </span>
                           <div className="flex items-center">
                              {filters.labels.length > 0 && (
                                 <span className="text-xs text-muted-foreground mr-1">
                                    {filters.labels.length}
                                 </span>
                              )}
                              <ChevronRight className="size-4" />
                           </div>
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setActive('dependencies')}
                           className="flex items-center justify-between cursor-pointer"
                        >
                           <span className="flex items-center gap-2">
                              <GitBranch className="size-4 text-muted-foreground" />
                              {tCommon('dependencies')}
                           </span>
                           <div className="flex items-center">
                              {filters.dependencies.length > 0 && (
                                 <span className="text-xs text-muted-foreground mr-1">
                                    {filters.dependencies.length}
                                 </span>
                              )}
                              <ChevronRight className="size-4" />
                           </div>
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setActive('sort')}
                           className="flex items-center justify-between cursor-pointer"
                        >
                           <span className="flex items-center gap-2">
                              <ArrowUpDown className="size-4 text-muted-foreground" />
                              {t('sortBy')}
                           </span>
                           <ChevronRight className="size-4" />
                        </CommandItem>
                     </CommandGroup>
                     {getActiveFiltersCount() > 0 && (
                        <>
                           <CommandSeparator />
                           <CommandGroup>
                              <CommandItem
                                 onSelect={() => clearFilters()}
                                 className="cursor-pointer"
                              >
                                 {tCommon('clearAllFilters')}
                              </CommandItem>
                           </CommandGroup>
                        </>
                     )}
                  </CommandList>
               </Command>
            ) : active === 'health' ? (
               <Command>
                  <div className="flex items-center border-b p-2">
                     <Button
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        onClick={() => setActive(null)}
                     >
                        <ChevronRight className="size-4 rotate-180" />
                     </Button>
                     <span className="ml-2 font-medium">{tCommon('health')}</span>
                  </div>
                  <CommandInput placeholder={t('searchHealth')} />
                  <CommandList>
                     <CommandEmpty>{t('noHealthFound')}</CommandEmpty>
                     <CommandGroup>
                        {allHealth.map((h) => (
                           <CommandItem
                              key={h.id}
                              value={`${h.id} ${tCatalog(`projectHealth.${h.id}`)}`}
                              onSelect={() => toggleFilter('health', h.id)}
                              className="flex items-center justify-between"
                           >
                              <div className="flex items-center gap-2">
                                 <span
                                    className="size-3 rounded-full"
                                    style={{ backgroundColor: h.color }}
                                 />
                                 {tCatalog(`projectHealth.${h.id}`)}
                              </div>
                              {filters.health.includes(h.id) && <CheckIcon size={16} />}
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  </CommandList>
               </Command>
            ) : active === 'priority' ? (
               <Command>
                  <div className="flex items-center border-b p-2">
                     <Button
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        onClick={() => setActive(null)}
                     >
                        <ChevronRight className="size-4 rotate-180" />
                     </Button>
                     <span className="ml-2 font-medium">{tCommon('priority')}</span>
                  </div>
                  <CommandInput placeholder={t('searchPriorities')} />
                  <CommandList>
                     <CommandEmpty>{t('noPrioritiesFound')}</CommandEmpty>
                     <CommandGroup>
                        {priorities.map((p) => (
                           <CommandItem
                              key={p.id}
                              value={`${p.id} ${priorityLabel(p)}`}
                              onSelect={() => toggleFilter('priority', p.id)}
                              className="flex items-center justify-between"
                           >
                              <div className="flex items-center gap-2">
                                 <p.icon className="text-muted-foreground size-4" />
                                 {priorityLabel(p)}
                              </div>
                              {filters.priority.includes(p.id) && <CheckIcon size={16} />}
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  </CommandList>
               </Command>
            ) : active === 'labels' ? (
               <Command>
                  <div className="flex items-center border-b p-2">
                     <Button
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        onClick={() => setActive(null)}
                     >
                        <ChevronRight className="size-4 rotate-180" />
                     </Button>
                     <span className="ml-2 font-medium">{tCommon('labels')}</span>
                  </div>
                  <CommandInput placeholder={t('searchProjectLabels')} />
                  <CommandList>
                     <CommandEmpty>{t('noProjectLabelsFound')}</CommandEmpty>
                     <CommandGroup>
                        {labels.map((label) => (
                           <CommandItem
                              key={label.id}
                              value={`${label.name} ${label.id}`}
                              onSelect={() => toggleFilter('labels', label.id)}
                              className="flex items-center justify-between"
                           >
                              <span className="flex items-center gap-2">
                                 <span
                                    className="size-2.5 rounded-full"
                                    style={{ backgroundColor: label.color }}
                                 />
                                 {label.name}
                              </span>
                              {filters.labels.includes(label.id) && <CheckIcon size={16} />}
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  </CommandList>
               </Command>
            ) : active === 'dependencies' ? (
               <Command>
                  <div className="flex items-center border-b p-2">
                     <Button
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        onClick={() => setActive(null)}
                     >
                        <ChevronRight className="size-4 rotate-180" />
                     </Button>
                     <span className="ml-2 font-medium">{tCommon('dependencies')}</span>
                  </div>
                  <CommandList>
                     <CommandGroup>
                        {dependencyFilters.map((filter) => (
                           <CommandItem
                              key={filter.id}
                              value={`${t(filter.labelKey)} ${filter.id}`}
                              onSelect={() => toggleFilter('dependencies', filter.id)}
                              className="flex items-center justify-between"
                           >
                              {t(filter.labelKey)}
                              {filters.dependencies.includes(filter.id) && <CheckIcon size={16} />}
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  </CommandList>
               </Command>
            ) : active === 'sort' ? (
               <Command>
                  <div className="flex items-center border-b p-2">
                     <Button
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        onClick={() => setActive(null)}
                     >
                        <ChevronRight className="size-4 rotate-180" />
                     </Button>
                     <span className="ml-2 font-medium">{t('sortBy')}</span>
                  </div>
                  <CommandList>
                     <CommandGroup heading={tCommon('title')}>
                        <CommandItem
                           onSelect={() => setSort('title-asc')}
                           className="flex items-center justify-between"
                        >
                           A → Z{sort === 'title-asc' && <CheckIcon size={16} />}
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setSort('title-desc')}
                           className="flex items-center justify-between"
                        >
                           Z → A{sort === 'title-desc' && <CheckIcon size={16} />}
                        </CommandItem>
                     </CommandGroup>
                     <CommandSeparator />
                     <CommandGroup heading={t('targetedDate')}>
                        <CommandItem
                           onSelect={() => setSort('date-asc')}
                           className="flex items-center justify-between"
                        >
                           {t('oldestToNewest')}
                           {sort === 'date-asc' && <CheckIcon size={16} />}
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setSort('date-desc')}
                           className="flex items-center justify-between"
                        >
                           {t('newestToOldest')}
                           {sort === 'date-desc' && <CheckIcon size={16} />}
                        </CommandItem>
                     </CommandGroup>
                     <CommandSeparator />
                     <CommandGroup heading={tCommon('status')}>
                        <CommandItem
                           onSelect={() => setSort('status-asc')}
                           className="flex items-center justify-between"
                        >
                           {t('lowestToHighest')}
                           {sort === 'status-asc' && <CheckIcon size={16} />}
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setSort('status-desc')}
                           className="flex items-center justify-between"
                        >
                           {t('highestToLowest')}
                           {sort === 'status-desc' && <CheckIcon size={16} />}
                        </CommandItem>
                     </CommandGroup>
                  </CommandList>
               </Command>
            ) : null}
         </PopoverContent>
      </Popover>
   );
}
