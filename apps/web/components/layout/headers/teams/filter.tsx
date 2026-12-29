'use client';

import { Button } from '@/components/ui/button';
import {
   Command,
   CommandGroup,
   CommandItem,
   CommandList,
   CommandSeparator,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useMemo, useState } from 'react';
import { ArrowUpDown, CheckIcon, ChevronRight, ListFilter, Shield } from 'lucide-react';
import type { Team } from '@/mock-data/teams';
import { useTeams } from '@/hooks/queries/use-teams-query';
import { useTeamsFilterStore } from '@/store/team-filter-store';
import { useTranslations } from 'use-intl';

type FilterType = 'membership' | 'sort' | 'identifiers';

const Membership: Array<'Joined' | 'Not-Joined'> = ['Joined', 'Not-Joined'];

export function Filter() {
   const t = useTranslations('layout');
   const tCommon = useTranslations('common');

   const [open, setOpen] = useState(false);
   const [active, setActive] = useState<FilterType | null>(null);
   const { data: teams = [] } = useTeams();

   const Identifiers: Team['id'][] = useMemo(() => {
      return teams.map((team) => team.id);
   }, [teams]);

   const { filters, sort, toggleFilter, clearFilters, getActiveFiltersCount, setSort } =
      useTeamsFilterStore();

   return (
      <Popover open={open} onOpenChange={setOpen}>
         <PopoverTrigger asChild>
            <Button size="xs" variant="ghost" className="relative">
               <ListFilter className="size-4 mr-1" />
               {tCommon('filter')}
               {getActiveFiltersCount() > 0 && (
                  <span className="absolute -top-1 -right-1 bg-primary text-primary-foreground text-[10px] rounded-full size-4 flex items-center justify-center">
                     {getActiveFiltersCount()}
                  </span>
               )}
            </Button>
         </PopoverTrigger>
         <PopoverContent className="p-0 w-60" align="start">
            {active === null ? (
               <Command>
                  <CommandList>
                     <CommandGroup>
                        <CommandItem
                           onSelect={() => setActive('membership')}
                           className="flex items-center justify-between cursor-pointer"
                        >
                           <span className="flex items-center gap-2">
                              <Shield className="size-4 text-muted-foreground" />
                              {tCommon('members')}
                           </span>
                           <div className="flex items-center">
                              {filters.membership.length > 0 && (
                                 <span className="text-xs text-muted-foreground mr-1">
                                    {filters.membership.length}
                                 </span>
                              )}
                              <ChevronRight className="size-4" />
                           </div>
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setActive('identifiers')}
                           className="flex items-center justify-between cursor-pointer"
                        >
                           <span className="flex items-center gap-2">
                              <Shield className="size-4 text-muted-foreground" />
                              {t('identifiers')}
                           </span>
                           <div className="flex items-center">
                              {filters.identifier.length > 0 && (
                                 <span className="text-xs text-muted-foreground mr-1">
                                    {filters.identifier.length}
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
            ) : active === 'membership' ? (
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
                     <span className="ml-2 font-medium">{tCommon('status')}</span>
                  </div>
                  <CommandList>
                     <CommandGroup>
                        {Membership.map((type) => (
                           <CommandItem
                              key={type}
                              value={type}
                              onSelect={() => toggleFilter('membership', type)}
                              className="flex items-center justify-between"
                           >
                              {type === 'Joined' ? t('joinedTeams') : t('notJoinedTeams')}
                              {filters.membership.includes(type) && <CheckIcon size={16} />}
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  </CommandList>
               </Command>
            ) : active === 'identifiers' ? (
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
                     <span className="ml-2 font-medium">{tCommon('status')}</span>
                  </div>
                  <CommandList>
                     <CommandGroup>
                        {Identifiers.map((id) => (
                           <CommandItem
                              key={id}
                              value={id}
                              onSelect={() => toggleFilter('identifier', id)}
                              className="flex items-center justify-between"
                           >
                              {id}
                              {filters.identifier.includes(id) && <CheckIcon size={16} />}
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
                     <CommandGroup heading={tCommon('name')}>
                        <CommandItem
                           onSelect={() => setSort('name-asc')}
                           className="flex items-center justify-between"
                        >
                           A → Z{sort === 'name-asc' && <CheckIcon size={16} />}
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setSort('name-desc')}
                           className="flex items-center justify-between"
                        >
                           Z → A{sort === 'name-desc' && <CheckIcon size={16} />}
                        </CommandItem>
                     </CommandGroup>
                     <CommandSeparator />
                     <CommandGroup heading={tCommon('members')}>
                        <CommandItem
                           onSelect={() => setSort('members-asc')}
                           className="flex items-center justify-between"
                        >
                           {t('noOfMembersAsc')}
                           {sort === 'members-asc' && <CheckIcon size={16} />}
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setSort('members-desc')}
                           className="flex items-center justify-between"
                        >
                           {t('noOfMembersDesc')}
                           {sort === 'members-desc' && <CheckIcon size={16} />}
                        </CommandItem>
                     </CommandGroup>
                     <CommandSeparator />
                     <CommandGroup heading={tCommon('projects')}>
                        <CommandItem
                           onSelect={() => setSort('projects-asc')}
                           className="flex items-center justify-between"
                        >
                           {t('noOfProjectsAsc')}
                           {sort === 'projects-asc' && <CheckIcon size={16} />}
                        </CommandItem>
                        <CommandItem
                           onSelect={() => setSort('projects-desc')}
                           className="flex items-center justify-between"
                        >
                           {t('noOfProjectsDesc')}
                           {sort === 'projects-desc' && <CheckIcon size={16} />}
                        </CommandItem>
                     </CommandGroup>
                  </CommandList>
               </Command>
            ) : null}
         </PopoverContent>
      </Popover>
   );
}
