'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
   countCompletedProjects,
   getRollupInitiativeProjects,
   indexProjects,
   INITIATIVE_HEALTH_META,
   INITIATIVE_STATUS_META,
} from '@/lib/initiative-utils';
import { Initiative } from '@/services/initiatives.service';
import type { InitiativeStatus as InitiativeStatusType } from '@/services/initiatives.service';
import type { Project } from '@/services/projects.service';
import { useInitiatives } from '@/hooks/queries/use-initiatives-query';
import { priorities } from '@/lib/priority-catalog';
import { useMembers } from '@/hooks/queries/use-members-query';
import { useProjects } from '@/hooks/queries/use-projects-query';
import { InitiativesFilterType, useInitiativesFilterStore } from '@/store/initiatives-filter-store';
import {
   InitiativesDisplayProperties,
   useInitiativesDisplayStore,
} from '@/store/initiatives-display-store';
import {
   BadgeCheck,
   CheckIcon,
   ChevronDown,
   ChevronRight,
   HeartPulse,
   ListFilter,
   PanelRight,
   SlidersHorizontal,
   UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { InitiativeStatusIcon } from './initiative-status-icon';
import { flattenInitiativeHierarchy } from '@/lib/initiative-hierarchy';
import { InitiativesSidePanel } from './initiatives-side-panel';
import { renderPriorityIcon } from '@/lib/priority-utils';
import { Skeleton } from '@/components/ui/skeleton';
import QueryErrorState from '@/components/common/query-error-state';
import { useTranslations } from 'use-intl';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';
import type { MessageKey } from '@/i18n/types';

const TABS = ['active', 'planned', 'all'] as const;

const TAB_ITEMS: { labelKey: MessageKey<'projects'>; value: (typeof TABS)[number] }[] = [
   { labelKey: 'active', value: 'active' },
   { labelKey: 'planned', value: 'planned' },
   { labelKey: 'allInitiatives', value: 'all' },
];

/* --------------------------------- filter --------------------------------- */

function InitiativesFilter() {
   const tCatalog = useTranslations('catalog');
   const { priorityLabel } = useCatalogLabels();
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const [open, setOpen] = useState(false);
   const [active, setActive] = useState<InitiativesFilterType | null>(null);
   const { filters, toggleFilter, clearFilters, getActiveFiltersCount } =
      useInitiativesFilterStore();
   const { data: members = [] } = useMembers();

   const count = getActiveFiltersCount();

   return (
      <Popover
         open={open}
         onOpenChange={(next) => {
            setOpen(next);
            if (!next) setActive(null);
         }}
      >
         <PopoverTrigger asChild>
            <Button size="xs" variant="ghost" className="relative">
               <ListFilter className="size-4" />
               {count > 0 && (
                  <span className="absolute -top-1 -right-1 size-4 rounded-full bg-primary text-primary-foreground text-[9px] inline-flex items-center justify-center">
                     {count}
                  </span>
               )}
            </Button>
         </PopoverTrigger>
         <PopoverContent align="end" className="w-60 p-0">
            <Command>
               <CommandInput placeholder={active ? t('filter') : t('addFilter')} />
               <CommandList>
                  <CommandEmpty>{t('noResults')}</CommandEmpty>
                  {!active && (
                     <CommandGroup>
                        <CommandItem onSelect={() => setActive('status')}>
                           <BadgeCheck className="size-4 text-muted-foreground" />
                           {tCommon('status')}
                           <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
                        </CommandItem>
                        <CommandItem onSelect={() => setActive('priority')}>
                           <SlidersHorizontal className="size-4 text-muted-foreground" />
                           {tCommon('priority')}
                           <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
                        </CommandItem>
                        <CommandItem onSelect={() => setActive('owner')}>
                           <UserRound className="size-4 text-muted-foreground" />
                           {tCommon('owner')}
                           <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
                        </CommandItem>
                        <CommandItem onSelect={() => setActive('health')}>
                           <HeartPulse className="size-4 text-muted-foreground" />
                           {tCommon('health')}
                           <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
                        </CommandItem>
                        {count > 0 && (
                           <CommandItem onSelect={() => clearFilters()}>
                              {tCommon('clearFilters')}
                           </CommandItem>
                        )}
                     </CommandGroup>
                  )}
                  {active === 'status' && (
                     <CommandGroup>
                        {(Object.keys(INITIATIVE_STATUS_META) as InitiativeStatusType[]).map(
                           (statusId) => (
                              <CommandItem
                                 key={statusId}
                                 onSelect={() => toggleFilter('status', statusId)}
                              >
                                 <InitiativeStatusIcon status={statusId} />
                                 {tCatalog(`initiativeStatus.${statusId}`)}
                                 {filters.status.includes(statusId) && (
                                    <CheckIcon className="ml-auto size-3.5" />
                                 )}
                              </CommandItem>
                           )
                        )}
                     </CommandGroup>
                  )}
                  {active === 'priority' && (
                     <CommandGroup>
                        {priorities.map((priority) => (
                           <CommandItem
                              key={priority.id}
                              onSelect={() => toggleFilter('priority', priority.id)}
                           >
                              <priority.icon className="size-4 text-muted-foreground" />
                              {priorityLabel(priority)}
                              {filters.priority.includes(priority.id) && (
                                 <CheckIcon className="ml-auto size-3.5" />
                              )}
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  )}
                  {active === 'owner' && (
                     <CommandGroup>
                        {members.slice(0, 10).map((member) => (
                           <CommandItem
                              key={member.id}
                              onSelect={() => toggleFilter('owner', member.id)}
                           >
                              <Avatar className="size-4">
                                 <AvatarImage src={member.avatarUrl} alt={member.name} />
                                 <AvatarFallback className="text-[8px]">
                                    {member.name[0]}
                                 </AvatarFallback>
                              </Avatar>
                              {member.name}
                              {filters.owner.includes(member.id) && (
                                 <CheckIcon className="ml-auto size-3.5" />
                              )}
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  )}
                  {active === 'health' && (
                     <CommandGroup>
                        {INITIATIVE_HEALTH_META.map((entry) => (
                           <CommandItem
                              key={entry.id}
                              onSelect={() => toggleFilter('health', entry.id)}
                           >
                              <span
                                 className="size-2.5 rounded-full"
                                 style={{ backgroundColor: entry.color }}
                              />
                              {tCatalog(`health.${entry.id}`)}
                              {filters.health.includes(entry.id) && (
                                 <CheckIcon className="ml-auto size-3.5" />
                              )}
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

/* ----------------------------- display options ---------------------------- */

const PROPERTY_CHIPS: {
   key: keyof InitiativesDisplayProperties;
   labelKey: MessageKey<'projects'>;
}[] = [
   { key: 'description', labelKey: 'description' },
   { key: 'status', labelKey: 'status' },
   { key: 'priority', labelKey: 'priority' },
   { key: 'owner', labelKey: 'owner' },
   { key: 'target', labelKey: 'targetDate' },
   { key: 'projects', labelKey: 'projects' },
   { key: 'health', labelKey: 'health' },
   { key: 'activeProjects', labelKey: 'activeProjects2' },
];

function InitiativesDisplayOptions() {
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const { grouping, ordering, displayProperties, setGrouping, setOrdering, toggleProperty } =
      useInitiativesDisplayStore();

   return (
      <Popover>
         <PopoverTrigger asChild>
            <Button size="xs" variant="ghost">
               <SlidersHorizontal className="size-4" />
            </Button>
         </PopoverTrigger>
         <PopoverContent align="end" className="w-80 p-3 flex flex-col gap-3">
            <div className="flex items-center justify-between">
               <span className="text-xs text-muted-foreground">{tCommon('grouping')}</span>
               <Select
                  value={grouping}
                  onValueChange={(value) => setGrouping(value as typeof grouping)}
               >
                  <SelectTrigger className="w-36 h-7 text-xs">
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="none">{tCommon('noGrouping')}</SelectItem>
                     <SelectItem value="status">{tCommon('status')}</SelectItem>
                  </SelectContent>
               </Select>
            </div>
            <div className="flex items-center justify-between">
               <span className="text-xs text-muted-foreground">{tCommon('ordering')}</span>
               <Select
                  value={ordering}
                  onValueChange={(value) => setOrdering(value as typeof ordering)}
               >
                  <SelectTrigger className="w-36 h-7 text-xs">
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="manual">{t('manual')}</SelectItem>
                     <SelectItem value="name">{tCommon('name')}</SelectItem>
                     <SelectItem value="target">{t('targetDate')}</SelectItem>
                  </SelectContent>
               </Select>
            </div>
            <div className="flex flex-col gap-2">
               <span className="text-xs text-muted-foreground">{tCommon('displayProperties')}</span>
               <div className="flex flex-wrap gap-1.5">
                  {PROPERTY_CHIPS.map(({ key, labelKey }) => (
                     <button
                        key={key}
                        onClick={() => toggleProperty(key)}
                        className={cn(
                           'px-2 py-0.5 rounded-md border text-xs transition-colors',
                           displayProperties[key]
                              ? 'bg-accent border-transparent'
                              : 'text-muted-foreground hover:bg-accent/50'
                        )}
                     >
                        {t(labelKey)}
                     </button>
                  ))}
               </div>
            </div>
         </PopoverContent>
      </Popover>
   );
}

/* ---------------------------------- rows ---------------------------------- */

const ACTIVE_DOT_COLORS: Record<string, string> = {
   'no-update': '#95a2b3',
   'on-track': '#4cb782',
   'at-risk': '#f2c94c',
   'off-track': '#eb5757',
};

function ActiveProjectDots({
   initiative,
   liveProjects,
   projectIndex,
}: {
   initiative: Initiative;
   liveProjects: Project[];
   projectIndex: ReturnType<typeof indexProjects>;
}) {
   const started = getRollupInitiativeProjects(initiative, liveProjects, projectIndex).filter(
      (project) => project.status.category === 'started'
   );
   const byHealth = new Map<string, number>();
   for (const project of started) {
      byHealth.set(project.health.id, (byHealth.get(project.health.id) ?? 0) + 1);
   }
   return (
      <span className="flex items-center gap-2">
         {[...byHealth.entries()].map(([healthId, count]) => (
            <span key={healthId} className="inline-flex items-center gap-1 text-xs">
               <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: ACTIVE_DOT_COLORS[healthId] ?? '#95a2b3' }}
               />
               {count}
            </span>
         ))}
      </span>
   );
}

function InitiativeRow({
   initiative,
   orgId,
   showStatus,
   depth,
   isContextOnly,
   hasVisibleChildren,
   isCollapsed,
   onToggle,
   liveProjects,
   projectIndex,
}: {
   initiative: Initiative;
   orgId: string;
   showStatus: boolean;
   depth: number;
   isContextOnly: boolean;
   hasVisibleChildren: boolean;
   isCollapsed: boolean;
   onToggle: (initiativeId: string) => void;
   liveProjects: Project[];
   projectIndex: ReturnType<typeof indexProjects>;
}) {
   const { projectHealthLabel } = useCatalogLabels();
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('projects');

   const { displayProperties } = useInitiativesDisplayStore();
   const projects = getRollupInitiativeProjects(initiative, liveProjects, projectIndex);
   const completed = countCompletedProjects(initiative, liveProjects, projectIndex);

   return (
      <div
         className={cn(
            'flex items-center gap-2 py-2 pr-6 border-b border-border/50 hover:bg-sidebar/50 transition-colors text-sm',
            isContextOnly && 'text-muted-foreground opacity-60'
         )}
         style={{ paddingLeft: `${24 + depth * 18}px` }}
      >
         <button
            type="button"
            className="inline-flex size-5 shrink-0 items-center justify-center rounded hover:bg-accent disabled:cursor-default disabled:hover:bg-transparent"
            aria-label={`${isCollapsed ? t('expand') : t('collapse')} ${initiative.name}`}
            aria-expanded={hasVisibleChildren ? !isCollapsed : undefined}
            disabled={!hasVisibleChildren}
            onClick={() => onToggle(initiative.id)}
         >
            {hasVisibleChildren ? (
               isCollapsed ? (
                  <ChevronRight className="size-3.5" />
               ) : (
                  <ChevronDown className="size-3.5" />
               )
            ) : null}
         </button>
         <Link
            href={`/${orgId}/initiative/${initiative.id}`}
            className="flex min-w-0 flex-1 items-center gap-2 text-sm"
         >
            <span className="inline-flex size-6 items-center justify-center rounded bg-muted/50 text-sm shrink-0">
               {initiative.icon}
            </span>
            <span className="flex flex-col min-w-0 flex-1">
               <span className="font-medium truncate">{initiative.name}</span>
               {displayProperties.description && initiative.description && (
                  <span className="text-xs text-muted-foreground truncate">
                     {initiative.description}
                  </span>
               )}
            </span>
            {showStatus && displayProperties.status && (
               <span className="hidden md:flex items-center gap-1.5 w-28 shrink-0 text-xs">
                  <InitiativeStatusIcon status={initiative.status} />
                  {tCatalog(`initiativeStatus.${initiative.status}`)}
               </span>
            )}
            {displayProperties.priority && (
               <span className="hidden sm:flex w-16 shrink-0 items-center">
                  {renderPriorityIcon(initiative.priority?.id, 'size-4 text-muted-foreground')}
               </span>
            )}
            {displayProperties.owner && (
               <span className="hidden sm:flex w-14 shrink-0">
                  {initiative.owner ? (
                     <Avatar className="size-5">
                        <AvatarImage src={initiative.owner.avatarUrl} alt={initiative.owner.name} />
                        <AvatarFallback className="text-[9px]">
                           {initiative.owner.name[0]}
                        </AvatarFallback>
                     </Avatar>
                  ) : (
                     <UserRound className="size-4 text-muted-foreground" />
                  )}
               </span>
            )}
            {displayProperties.target && (
               <span className="hidden md:block w-20 shrink-0 text-xs text-muted-foreground">
                  {initiative.target ?? '—'}
               </span>
            )}
            {displayProperties.projects && (
               <span className="hidden md:flex items-center gap-1 w-16 shrink-0 text-xs text-muted-foreground">
                  <BadgeCheck className="size-3.5 text-violet-400" />
                  {completed} / {projects.length}
               </span>
            )}
            {displayProperties.health && (
               <span className="hidden xl:flex items-center gap-1.5 w-28 shrink-0 text-xs text-muted-foreground">
                  <span
                     className={cn(
                        'size-3.5 rounded-full border-2 shrink-0',
                        initiative.health.id === 'no-update' && 'border-muted-foreground/40'
                     )}
                     style={
                        initiative.health.id !== 'no-update'
                           ? { borderColor: initiative.health.color }
                           : undefined
                     }
                  />
                  {initiative.health.id === 'no-update'
                     ? t('noUpdates')
                     : projectHealthLabel(initiative.health)}
               </span>
            )}
            {displayProperties.activeProjects && (
               <span className="hidden xl:block w-24 shrink-0">
                  <ActiveProjectDots
                     initiative={initiative}
                     liveProjects={liveProjects}
                     projectIndex={projectIndex}
                  />
               </span>
            )}
         </Link>
      </div>
   );
}

/* ---------------------------------- page ---------------------------------- */

export default function Initiatives() {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const [tab, setTab] = useQueryState('tab', parseAsStringLiteral(TABS).withDefault('active'));
   const { filters } = useInitiativesFilterStore();
   const { grouping, ordering, displayProperties } = useInitiativesDisplayStore();
   const [showPanel, setShowPanel] = useState(true);
   const [collapsedInitiatives, setCollapsedInitiatives] = useState<Set<string>>(() => new Set());
   const { data: initiatives = [], isLoading, isError, error, refetch } = useInitiatives();
   const { data: liveProjects = [] } = useProjects();
   const projectIndex = useMemo(() => indexProjects(liveProjects), [liveProjects]);

   const orderedInitiatives = useMemo(() => {
      const list = initiatives.slice();
      if (ordering === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
      else if (ordering === 'target')
         list.sort((a, b) => (a.target ?? '').localeCompare(b.target ?? ''));
      return list;
   }, [initiatives, ordering]);

   const displayed = useMemo(() => {
      let list = orderedInitiatives;
      if (tab !== 'all') list = list.filter((initiative) => initiative.status === tab);
      if (filters.status.length > 0) {
         list = list.filter((initiative) => filters.status.includes(initiative.status));
      }
      if (filters.priority.length > 0) {
         list = list.filter((initiative) => filters.priority.includes(initiative.priority.id));
      }
      if (filters.owner.length > 0) {
         list = list.filter(
            (initiative) => initiative.owner && filters.owner.includes(initiative.owner.id)
         );
      }
      if (filters.health.length > 0) {
         list = list.filter((initiative) => filters.health.includes(initiative.health.id));
      }
      return list;
   }, [tab, filters, orderedInitiatives]);

   const toggleCollapsed = (initiativeId: string) => {
      setCollapsedInitiatives((current) => {
         const next = new Set(current);
         if (next.has(initiativeId)) next.delete(initiativeId);
         else next.add(initiativeId);
         return next;
      });
   };

   useEffect(() => {
      const collapsibleIds = initiatives
         .filter((initiative) => (initiative.childInitiativeIds?.length ?? 0) > 0)
         .map((initiative) => initiative.id);
      const onKeyDown = (event: KeyboardEvent) => {
         const target = event.target;
         if (
            event.key.toLowerCase() !== 't' ||
            event.metaKey ||
            event.ctrlKey ||
            event.altKey ||
            !(target instanceof HTMLElement) ||
            target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]')
         ) {
            return;
         }
         setCollapsedInitiatives((current) =>
            collapsibleIds.every((id) => current.has(id)) ? new Set() : new Set(collapsibleIds)
         );
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
   }, [initiatives]);

   const groups = useMemo(() => {
      if (grouping !== 'status') return null;
      return (Object.keys(INITIATIVE_STATUS_META) as InitiativeStatusType[])
         .map((statusId) => ({
            statusId,
            items: displayed.filter((initiative) => initiative.status === statusId),
         }))
         .map((group) => ({
            ...group,
            rows: flattenInitiativeHierarchy(
               orderedInitiatives,
               group.items.map((initiative) => initiative.id),
               collapsedInitiatives
            ),
         }))
         .filter((group) => group.items.length > 0);
   }, [grouping, displayed, orderedInitiatives, collapsedInitiatives]);

   const rows = useMemo(
      () =>
         flattenInitiativeHierarchy(
            orderedInitiatives,
            displayed.map((initiative) => initiative.id),
            collapsedInitiatives
         ),
      [orderedInitiatives, displayed, collapsedInitiatives]
   );

   const showStatus = tab === 'all';

   if (isLoading) {
      return (
         <div className="w-full h-full p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
               <div
                  key={i}
                  className="flex items-center gap-4 py-3 px-4 rounded border border-border/40"
               >
                  <Skeleton className="size-6 rounded" />
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="size-5 rounded-full" />
               </div>
            ))}
         </div>
      );
   }

   if (isError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.initiatives')}
            error={error}
            onRetry={refetch}
         />
      );
   }

   return (
      <div className="w-full h-full flex overflow-hidden">
         <div className="flex-1 min-w-0 h-full overflow-y-auto">
            <div className="flex items-center justify-between px-6 pt-3 pb-2 sticky top-0 bg-background z-10">
               <div className="flex items-center gap-1.5">
                  {TAB_ITEMS.map((item) => (
                     <button
                        key={item.value}
                        onClick={() => setTab(item.value)}
                        className={cn(
                           'px-2.5 py-1 rounded-md border text-xs font-medium transition-colors',
                           tab === item.value
                              ? 'bg-accent border-transparent'
                              : 'text-muted-foreground hover:bg-accent/50'
                        )}
                     >
                        {t(item.labelKey)}
                     </button>
                  ))}
               </div>
               <div className="flex items-center gap-1">
                  <InitiativesFilter />
                  <InitiativesDisplayOptions />
                  <Button
                     size="xs"
                     variant={showPanel ? 'secondary' : 'ghost'}
                     onClick={() => setShowPanel((value) => !value)}
                  >
                     <PanelRight className="size-4" />
                  </Button>
               </div>
            </div>

            <div className="flex items-center gap-2 px-6 py-1.5 text-xs text-muted-foreground border-b">
               <span className="flex-1">{tCommon('name')}</span>
               {showStatus && displayProperties.status && (
                  <span className="hidden md:block w-28 shrink-0">{tCommon('status')}</span>
               )}
               {displayProperties.priority && (
                  <span className="hidden sm:block w-16 shrink-0">{tCommon('priority')}</span>
               )}
               {displayProperties.owner && (
                  <span className="hidden sm:block w-14 shrink-0">{tCommon('owner')}</span>
               )}
               {displayProperties.target && (
                  <span className="hidden md:block w-20 shrink-0">{t('target')}</span>
               )}
               {displayProperties.projects && (
                  <span className="hidden md:block w-16 shrink-0">{tCommon('projects')}</span>
               )}
               {displayProperties.health && (
                  <span className="hidden xl:block w-28 shrink-0">{tCommon('health')}</span>
               )}
               {displayProperties.activeProjects && (
                  <span className="hidden xl:block w-24 shrink-0">{t('activeProjects')}</span>
               )}
            </div>

            {groups
               ? groups.map((group) => (
                    <div key={group.statusId}>
                       <div className="flex items-center gap-2 px-6 h-9 text-sm font-medium bg-[color-mix(in_oklab,var(--accent)_30%,var(--container))] border-b border-border/40">
                          <InitiativeStatusIcon status={group.statusId} />
                          {tCatalog(`initiativeStatus.${group.statusId}`)}
                          <span className="text-xs text-muted-foreground">
                             {group.items.length}
                          </span>
                       </div>
                       {group.rows.map((row) => (
                          <InitiativeRow
                             key={row.key}
                             initiative={row.initiative}
                             orgId={orgId}
                             showStatus={showStatus}
                             depth={row.depth}
                             isContextOnly={row.isContextOnly}
                             hasVisibleChildren={row.hasVisibleChildren}
                             isCollapsed={row.isCollapsed}
                             onToggle={toggleCollapsed}
                             liveProjects={liveProjects}
                             projectIndex={projectIndex}
                          />
                       ))}
                    </div>
                 ))
               : rows.map((row) => (
                    <InitiativeRow
                       key={row.key}
                       initiative={row.initiative}
                       orgId={orgId}
                       showStatus={showStatus}
                       depth={row.depth}
                       isContextOnly={row.isContextOnly}
                       hasVisibleChildren={row.hasVisibleChildren}
                       isCollapsed={row.isCollapsed}
                       onToggle={toggleCollapsed}
                       liveProjects={liveProjects}
                       projectIndex={projectIndex}
                    />
                 ))}
         </div>
         {showPanel && <InitiativesSidePanel initiatives={displayed} />}
      </div>
   );
}
