'use client';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Project } from '@/mock-data/projects';
import { useProjects } from '@/hooks/queries/use-projects-query';
import { useTeams } from '@/hooks/queries/use-teams-query';
import { useProjectsFilterStore } from '@/store/projects-filter-store';
import { useProjectsDisplayStore } from '@/store/projects-display-store';
import { useRightPanelStore } from '@/store/right-panel-store';
import { BarChart3 } from 'lucide-react';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useMemo } from 'react';
import { groupProjects, type ProjectGroupBucket } from '@/lib/project-grouping';
import { Filter } from '@/components/layout/headers/projects/filter';
import ProjectsBoard from './projects-board';
import { ProjectsDisplayOptions } from './projects-display-options';
import ProjectsInsightsPanel from './projects-insights-panel';
import ProjectsList from './projects-list';
import ProjectsTimeline from './projects-timeline';
import { Skeleton } from '@/components/ui/skeleton';
import QueryErrorState from '@/components/common/query-error-state';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

export type ProjectGroup = ProjectGroupBucket;

const TABS = ['all', 'active'] as const;

const TAB_ITEMS: { labelKey: MessageKey<'projects'>; value: (typeof TABS)[number] }[] = [
   { labelKey: 'allProjects', value: 'all' },
   { labelKey: 'activeProjects2', value: 'active' },
];

/** Status categories considered "active" for the Active projects tab. */
const ACTIVE_CATEGORIES = new Set(['triage', 'backlog', 'unstarted', 'started']);
/** Categories hidden by "Show closed projects: Hide closed". */
const CLOSED_CATEGORIES = new Set(['completed', 'canceled']);
const PRIORITY_ORDER = ['urgent', 'high', 'medium', 'low', 'no-priority'];
const STATUS_CATEGORY_ORDER = ['backlog', 'unstarted', 'started', 'completed', 'canceled'];
const HEALTH_ORDER = ['off-track', 'at-risk', 'on-track', 'no-update'];

function orderIndex(order: string[], value: string) {
   const index = order.indexOf(value);
   return index < 0 ? order.length : index;
}

function projectIncludesTeam(project: Project, teamId: string) {
   return project.teamId === teamId || project.teamIds?.includes(teamId) === true;
}

/**
 * Projects page. With a `teamId` the whole page (tabs, filters, display
 * options, views, insights) is scoped to that team's projects.
 */
export default function Projects({ teamId }: { teamId?: string }) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const { filters } = useProjectsFilterStore();
   const { viewTypes, grouping, ordering, closedProjects, showEmptyGroups } =
      useProjectsDisplayStore();
   const { openPanel, togglePanel } = useRightPanelStore();
   const [tab, setTab] = useQueryState('tab', parseAsStringLiteral(TABS).withDefault('all'));
   const viewType = viewTypes[tab];
   const { data: projects = [], isLoading, isError, error, refetch } = useProjects(teamId);
   const {
      data: teams = [],
      isError: isTeamsError,
      error: teamsError,
      refetch: refetchTeams,
   } = useTeams();

   const displayed = useMemo(() => {
      let list = projects.slice();

      if (teamId) {
         list = list.filter((project) => projectIncludesTeam(project, teamId));
      }
      if (tab === 'active') {
         list = list.filter((project) => ACTIVE_CATEGORIES.has(project.status.category));
      }
      if (closedProjects === 'hide') {
         list = list.filter((project) => !CLOSED_CATEGORIES.has(project.status.category));
      }
      if (filters.health.length > 0) {
         const healthSet = new Set(filters.health);
         list = list.filter((project) => healthSet.has(project.health.id));
      }
      if (filters.priority.length > 0) {
         const prioritySet = new Set(filters.priority);
         list = list.filter((project) => prioritySet.has(project.priority.id));
      }
      if (filters.labels.length > 0) {
         const labelSet = new Set(filters.labels);
         list = list.filter((project) => project.labels.some((label) => labelSet.has(label.id)));
      }
      if (filters.dependencies.length > 0) {
         list = list.filter((project) => {
            const blockedByCount = project.blockedByIds?.length ?? 0;
            const blockingCount = project.blockingIds?.length ?? 0;
            return filters.dependencies.some((filter) => {
               if (filter === 'has-dependencies') return blockedByCount + blockingCount > 0;
               if (filter === 'has-blocking-dependency') return blockingCount > 0;
               if (filter === 'has-blocked-by-dependency') return blockedByCount > 0;
               if (filter === 'has-violated-dependencies') {
                  return (
                     (project.violatedBlockedByIds?.length ?? 0) +
                        (project.violatedBlockingIds?.length ?? 0) >
                     0
                  );
               }
               return false;
            });
         });
      }

      const compare = (a: Project, b: Project) => {
         let result: number;
         switch (ordering) {
            case 'title':
               result = a.name.localeCompare(b.name);
               break;
            case 'target-date':
               result = (a.targetDate ?? '').localeCompare(b.targetDate ?? '');
               break;
            case 'priority':
               result =
                  orderIndex(PRIORITY_ORDER, a.priority.id) -
                  orderIndex(PRIORITY_ORDER, b.priority.id);
               break;
            case 'status':
               result =
                  orderIndex(STATUS_CATEGORY_ORDER, a.status.category) -
                     orderIndex(STATUS_CATEGORY_ORDER, b.status.category) ||
                  (a.status.position ?? 0) - (b.status.position ?? 0) ||
                  a.status.name.localeCompare(b.status.name);
               break;
            case 'health':
               result =
                  orderIndex(HEALTH_ORDER, a.health.id) - orderIndex(HEALTH_ORDER, b.health.id);
               break;
            case 'start-date':
            default:
               result = (a.startDate ?? '').localeCompare(b.startDate ?? '');
         }
         return result || a.name.localeCompare(b.name);
      };
      return list.sort(compare);
   }, [tab, closedProjects, filters, ordering, teamId, projects]);

   const groups = useMemo<ProjectGroup[]>(
      () =>
         groupProjects(displayed, grouping, tCatalog, {
            teams,
            teamId,
            showEmpty: showEmptyGroups,
         }),
      [displayed, grouping, showEmptyGroups, tCatalog, teamId, teams]
   );

   if (isLoading) {
      return (
         <div className="w-full h-full flex flex-col overflow-hidden">
            <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10 shrink-0">
               <div className="flex items-center gap-2">
                  <Skeleton className="h-7 w-24 rounded-full" />
                  <Skeleton className="h-7 w-28 rounded-full" />
               </div>
            </div>
            <div className="flex-1 p-6 space-y-3">
               {[1, 2, 3, 4, 5].map((i) => (
                  <div
                     key={i}
                     className="flex items-center gap-4 p-3 rounded-lg border border-border/40"
                  >
                     <Skeleton className="size-5 rounded" />
                     <Skeleton className="h-4 flex-1" />
                     <Skeleton className="h-4 w-20" />
                     <Skeleton className="h-4 w-24" />
                     <Skeleton className="size-6 rounded-full" />
                  </div>
               ))}
            </div>
         </div>
      );
   }

   if (isError) {
      return (
         <div className="flex h-full items-center justify-center p-6">
            <div className="max-w-md space-y-3 text-center">
               <h2 className="text-sm font-semibold">{t('couldNotLoadProjects')}</h2>
               <p className="text-xs text-muted-foreground">
                  {error instanceof Error ? error.message : t('theProjectsRequestFailed')}
               </p>
               <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                  {tCommon('retry')}
               </Button>
            </div>
         </div>
      );
   }

   if (grouping === 'team' && isTeamsError) {
      return (
         <QueryErrorState
            subject={t('teamsForProjectGrouping')}
            error={teamsError}
            onRetry={() => void refetchTeams()}
         />
      );
   }

   return (
      <div className="w-full h-full flex flex-col overflow-hidden">
         {/* Tabs + view controls (Linear-style) */}
         <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10 shrink-0">
            <div className="flex items-center gap-1">
               {TAB_ITEMS.map((item) => {
                  const isActive = tab === item.value;
                  return (
                     <button
                        key={item.value}
                        type="button"
                        onClick={() => void setTab(item.value === 'all' ? null : item.value)}
                        className={cn(
                           'px-2.5 h-7 inline-flex items-center rounded-full border text-xs font-medium transition-colors',
                           isActive
                              ? 'bg-accent text-foreground border-border'
                              : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-accent/50'
                        )}
                     >
                        {t(item.labelKey)}
                     </button>
                  );
               })}
            </div>
            <div className="flex items-center gap-1">
               <Filter />
               <ProjectsDisplayOptions />
               <Button
                  size="xs"
                  variant={openPanel === 'insights' ? 'secondary' : 'ghost'}
                  onClick={() => togglePanel('insights')}
                  aria-label={t('toggleProjectsInsightsPanel')}
               >
                  <BarChart3 className="size-4" />
               </Button>
            </div>
         </div>

         <div className="flex-1 min-h-0 w-full flex overflow-hidden">
            <div className="flex-1 min-w-0 h-full overflow-hidden">
               {viewType === 'timeline' && <ProjectsTimeline groups={groups} />}
               {viewType === 'board' && <ProjectsBoard groups={groups} />}
               {viewType === 'list' && <ProjectsList groups={groups} />}
            </div>

            {openPanel === 'insights' && (
               <aside className="hidden lg:flex w-[360px] shrink-0 border-l h-full overflow-hidden bg-container">
                  <ProjectsInsightsPanel projects={displayed} />
               </aside>
            )}
         </div>
      </div>
   );
}
