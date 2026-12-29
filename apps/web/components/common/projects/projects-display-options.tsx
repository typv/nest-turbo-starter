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
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import {
   PROJECT_DISPLAY_PROPERTIES,
   ProjectsGrouping,
   ProjectsOrdering,
   ProjectsViewType,
   useProjectsDisplayStore,
} from '@/store/projects-display-store';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import {
   ArrowUpDown,
   ArrowUpNarrowWide,
   ChartNoAxesGantt,
   LayoutGrid,
   List,
   SlidersHorizontal,
} from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

const VIEW_TYPES: {
   value: ProjectsViewType;
   labelKey: MessageKey<'projects'>;
   icon: React.ElementType;
}[] = [
   { value: 'list', labelKey: 'list', icon: List },
   { value: 'board', labelKey: 'board', icon: LayoutGrid },
   { value: 'timeline', labelKey: 'timeline', icon: ChartNoAxesGantt },
];

const GROUPINGS: { value: ProjectsGrouping; labelKey: MessageKey<'projects'> }[] = [
   { value: 'none', labelKey: 'noGrouping' },
   { value: 'team', labelKey: 'team' },
   { value: 'lead', labelKey: 'lead' },
   { value: 'member', labelKey: 'member' },
   { value: 'status', labelKey: 'status' },
   { value: 'status-type', labelKey: 'statusType' },
   { value: 'priority', labelKey: 'priority' },
   { value: 'label', labelKey: 'label' },
   { value: 'health', labelKey: 'health' },
];

const ORDERINGS: { value: ProjectsOrdering; labelKey: MessageKey<'projects'> }[] = [
   { value: 'start-date', labelKey: 'startDate' },
   { value: 'target-date', labelKey: 'targetDate' },
   { value: 'title', labelKey: 'title' },
   { value: 'priority', labelKey: 'priority' },
   { value: 'status', labelKey: 'status' },
   { value: 'health', labelKey: 'health' },
];

function OptionRow({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
   return (
      <div className="flex items-center justify-between gap-3 min-h-8">
         <span className="text-sm">{label}</span>
         {children}
      </div>
   );
}

/** Linear-style Display popover for the Projects page (List/Board/Timeline). */
export function ProjectsDisplayOptions() {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const [tab] = useQueryState(
      'tab',
      parseAsStringLiteral(['all', 'active'] as const).withDefault('all')
   );
   const {
      viewTypes,
      grouping,
      ordering,
      closedProjects,
      showEmptyGroups,
      showProjectList,
      showWeekNumbers,
      displayProperties,
      setViewType,
      setGrouping,
      setOrdering,
      setClosedProjects,
      setShowEmptyGroups,
      setShowProjectList,
      setShowWeekNumbers,
      toggleDisplayProperty,
      resetDisplaySettings,
   } = useProjectsDisplayStore();
   const viewType = viewTypes[tab];

   return (
      <Popover>
         <PopoverTrigger asChild>
            <Button size="xs" variant="ghost" aria-label={t('displayOptions')}>
               <SlidersHorizontal className="size-4" />
            </Button>
         </PopoverTrigger>
         <PopoverContent align="end" className="w-[420px] p-0">
            <div className="p-3 flex flex-col gap-3">
               {/* View switcher */}
               <div className="grid grid-cols-3 gap-2">
                  {VIEW_TYPES.map((view) => (
                     <button
                        key={view.value}
                        type="button"
                        onClick={() => setViewType(tab, view.value)}
                        className={cn(
                           'flex items-center justify-center gap-1.5 h-9 rounded-full border text-sm transition-colors',
                           viewType === view.value
                              ? 'bg-accent text-foreground border-border font-medium'
                              : 'border-border/60 text-muted-foreground hover:text-foreground hover:bg-accent/40'
                        )}
                     >
                        <view.icon className="size-4" />
                        {t(view.labelKey)}
                     </button>
                  ))}
               </div>

               {/* Grouping / ordering */}
               <div className="flex flex-col gap-1.5">
                  <OptionRow
                     label={
                        <span className="flex items-center gap-2">
                           <ArrowUpDown className="size-4 text-muted-foreground" />
                           {tCommon('grouping')}
                        </span>
                     }
                  >
                     <Select
                        value={grouping}
                        onValueChange={(value) => setGrouping(value as ProjectsGrouping)}
                     >
                        <SelectTrigger className="h-8 w-36 text-xs">
                           <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                           {GROUPINGS.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                 {t(option.labelKey)}
                              </SelectItem>
                           ))}
                        </SelectContent>
                     </Select>
                  </OptionRow>
                  <OptionRow
                     label={
                        <span className="flex items-center gap-2">
                           <ArrowUpNarrowWide className="size-4 text-muted-foreground" />
                           {tCommon('ordering')}
                        </span>
                     }
                  >
                     <Select
                        value={ordering}
                        onValueChange={(value) => setOrdering(value as ProjectsOrdering)}
                     >
                        <SelectTrigger className="h-8 w-36 text-xs">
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
                  </OptionRow>
               </div>

               <div className="border-t -mx-3" />

               <OptionRow label={t('showClosedProjects')}>
                  <Select
                     value={closedProjects}
                     onValueChange={(value) => setClosedProjects(value as 'all' | 'hide')}
                  >
                     <SelectTrigger className="h-8 w-36 text-xs">
                        <SelectValue />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value="all">{t('all')}</SelectItem>
                        <SelectItem value="hide">{t('hideClosed')}</SelectItem>
                     </SelectContent>
                  </Select>
               </OptionRow>

               <div className="border-t -mx-3" />

               {/* Per-view options */}
               <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">
                     {viewType === 'timeline'
                        ? t('timelineOptions')
                        : viewType === 'board'
                          ? t('boardOptions')
                          : t('listOptions')}
                  </span>
                  {viewType === 'timeline' && (
                     <>
                        <OptionRow label={t('showProjectList')}>
                           <Switch checked={showProjectList} onCheckedChange={setShowProjectList} />
                        </OptionRow>
                        <OptionRow label={t('showWeekNumbers')}>
                           <Switch checked={showWeekNumbers} onCheckedChange={setShowWeekNumbers} />
                        </OptionRow>
                     </>
                  )}
                  <OptionRow
                     label={viewType === 'board' ? t('showEmptyColumns') : t('showEmptyGroups')}
                  >
                     <Switch checked={showEmptyGroups} onCheckedChange={setShowEmptyGroups} />
                  </OptionRow>
               </div>

               {/* Display properties */}
               <div className="flex flex-col gap-2">
                  <span className="text-sm text-muted-foreground">
                     {tCommon('displayProperties')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                     {PROJECT_DISPLAY_PROPERTIES.map((property) => {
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
                              {tCatalog(`projectProperty.${property}`)}
                           </button>
                        );
                     })}
                  </div>
               </div>
            </div>

            <div className="border-t px-3 py-2.5 flex items-center justify-between">
               <button
                  type="button"
                  onClick={resetDisplaySettings}
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
               >
                  {t('reset')}
               </button>
               <button
                  type="button"
                  disabled
                  title={t('workspaceWideDisplayDefaultsAre')}
                  className="text-sm text-muted-foreground/50 cursor-not-allowed"
               >
                  {tCommon('setDefaultForEveryone')}
               </button>
            </div>
         </PopoverContent>
      </Popover>
   );
}
