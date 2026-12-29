'use client';

import QueryErrorState from '@/components/common/query-error-state';
import { applyIssueFilters } from '@/components/common/issues/issue-filter-columns';
import { GroupedIssuesView } from '@/components/common/issues/grouped-issues-view';
import { InsightsPanel } from '@/components/common/issues/insights-panel';
import { IssueFilterBar } from '@/components/common/issues/issue-filter-bar';
import { SearchIssues } from '@/components/common/issues/search-issues';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Issue } from '@/mock-data/issues';
import { priorities } from '@/lib/priority-catalog';
import type { Member } from '@/services/members.service';
import { useLabels } from '@/hooks/queries/use-labels-query';
import { useTeams } from '@/hooks/queries/use-teams-query';
import { useProjects } from '@/hooks/queries/use-projects-query';
import { useIssues } from '@/hooks/queries/use-issues-query';
import { memberStatusColors } from '@/lib/member-status';
import { mergeWorkflowStatuses } from '@/lib/issue-statuses';
import { serializeIssueFilters } from '@/lib/issue-filter-query';
import { useFilterStore } from '@/store/filter-store';
import { usePresenceStore } from '@/store/presence-store';
import { useRightPanelStore } from '@/store/right-panel-store';
import { useSearchStore } from '@/store/search-store';
import { renderProjectIcon } from '@/lib/project-utils';
import { useViewStore } from '@/store/view-store';
import { parseAsString, useQueryState } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'use-intl';
import { useFormatters } from '@/i18n/use-formatters';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';
import type { MessageKey } from '@/i18n/types';

const presenceLabel: Record<string, MessageKey<'workspace'>> = {
   online: 'onlineNow',
   away: 'away',
   offline: 'offline',
};

interface BreakdownRow {
   key: string;
   label: string;
   leading: React.ReactNode;
   count: number;
}

function countBy(issues: Issue[], keyOf: (issue: Issue) => string[]): Map<string, number> {
   const map = new Map<string, number>();
   for (const issue of issues) {
      for (const key of keyOf(issue)) {
         map.set(key, (map.get(key) ?? 0) + 1);
      }
   }
   return map;
}

function BreakdownList({ rows }: { rows: BreakdownRow[] }) {
   const tCommon = useTranslations('common');

   if (rows.length === 0) {
      return (
         <p className="text-xs text-muted-foreground px-1 py-3">{tCommon('nothingToShowYet')}</p>
      );
   }
   return (
      <div className="flex flex-col">
         {rows.map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-3 py-2">
               <div className="flex items-center gap-2 min-w-0">
                  {row.leading}
                  <span className="text-sm truncate">{row.label}</span>
               </div>
               <span className="text-sm text-muted-foreground shrink-0">{row.count}</span>
            </div>
         ))}
      </div>
   );
}

/** Client-only relative/local time values (avoid SSR hydration mismatches). */
function useClientTimes(member: Member) {
   const { formatDistance } = useFormatters();
   const [localTime, setLocalTime] = useState<string | null>(null);
   const [joinedAgo, setJoinedAgo] = useState<string | null>(null);

   useEffect(() => {
      const update = () => {
         try {
            setLocalTime(
               new Intl.DateTimeFormat('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                  timeZone: member.timezone,
               }).format(new Date())
            );
         } catch {
            setLocalTime(null);
         }
      };
      update();
      const interval = setInterval(update, 30_000);
      setJoinedAgo(member.joinedDate ? formatDistance(new Date(member.joinedDate)) : null);
      return () => clearInterval(interval);
   }, [formatDistance, member]);

   return { localTime, joinedAgo };
}

/**
 * Member profile (Linear-style): assigned / created issues grouped by
 * status, with a right panel showing identity, teams, projects and
 * per-label / priority / project / team breakdowns.
 */
export default function MemberProfile({ member }: { member: Member }) {
   const { roleLabel } = useCatalogLabels();
   const { priorityLabel } = useCatalogLabels();
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const { filters } = useFilterStore();
   const issuesQuery = useIssues({ advancedFilters: serializeIssueFilters(filters) });
   const { data: issues = [] } = issuesQuery;
   const [activeTab] = useQueryState('tab', parseAsString.withDefault('assigned'));
   const { localTime, joinedAgo } = useClientTimes(member);
   const liveStatus = usePresenceStore((state) => state.getStatus(member.id, member.status));
   const { isSearchOpen, searchQuery } = useSearchStore();
   const { viewType } = useViewStore();
   const { openPanel } = useRightPanelStore();
   const teamsQuery = useTeams();
   const projectsQuery = useProjects();
   const labelsQuery = useLabels('issue');
   const { data: teams = [] } = teamsQuery;
   const { data: projects = [] } = projectsQuery;
   const { data: labels = [] } = labelsQuery;
   const profileQueries = [issuesQuery, teamsQuery, projectsQuery, labelsQuery];
   const profileError = profileQueries.find((query) => query.isError);

   const isSearching = isSearchOpen && searchQuery.trim() !== '';
   const isViewTypeGrid = viewType === 'grid';

   const scopedIssues = useMemo(() => {
      if (activeTab === 'created') {
         return issues.filter((issue) => issue.creatorId === member.id);
      }
      return issues.filter((issue) => issue.assignee?.id === member.id);
   }, [issues, activeTab, member.id]);

   const displayedIssues = useMemo(
      () => applyIssueFilters(scopedIssues, filters),
      [scopedIssues, filters]
   );
   const statuses = useMemo(
      () => mergeWorkflowStatuses(scopedIssues.map((issue) => issue.status)),
      [scopedIssues]
   );

   const memberTeams = useMemo(
      () => teams.filter((team) => (member.teamIds ?? []).includes(team.id)),
      [teams, member.teamIds]
   );

   const memberProjects = useMemo(() => {
      const led = projects.filter((project) => project.lead?.id === member.id);
      const fromIssues = displayedIssues
         .map((issue) => issue.project)
         .filter((project): project is NonNullable<typeof project> => Boolean(project));
      const seen = new Set<string>();
      const merged = [...led, ...fromIssues].filter((project) => {
         if (seen.has(project.id)) return false;
         seen.add(project.id);
         return true;
      });
      return merged;
   }, [displayedIssues, member.id, projects]);

   const labelRows = useMemo<BreakdownRow[]>(() => {
      const counts = countBy(displayedIssues, (issue) => issue.labels.map((label) => label.id));
      return labels
         .filter((label) => counts.has(label.id))
         .map((label) => ({
            key: label.id,
            label: label.name,
            leading: (
               <span
                  className="size-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: label.color }}
               />
            ),
            count: counts.get(label.id) ?? 0,
         }))
         .sort((a, b) => b.count - a.count);
   }, [displayedIssues, labels]);

   const priorityRows = useMemo<BreakdownRow[]>(() => {
      const counts = countBy(displayedIssues, (issue) => [issue.priority.id]);
      return priorities
         .filter((priority) => counts.has(priority.id))
         .map((priority) => ({
            key: priority.id,
            label: priorityLabel(priority),
            leading: <priority.icon className="size-3.5 text-muted-foreground shrink-0" />,
            count: counts.get(priority.id) ?? 0,
         }))
         .sort((a, b) => b.count - a.count);
   }, [displayedIssues, priorityLabel]);

   const projectRows = useMemo<BreakdownRow[]>(() => {
      const counts = countBy(displayedIssues, (issue) => (issue.project ? [issue.project.id] : []));
      return projects
         .filter((project) => counts.has(project.id))
         .map((project) => ({
            key: project.id,
            label: project.name,
            leading: renderProjectIcon(project.icon, 'size-3.5 text-muted-foreground shrink-0'),
            count: counts.get(project.id) ?? 0,
         }))
         .sort((a, b) => b.count - a.count);
   }, [displayedIssues, projects]);

   const teamRows = useMemo<BreakdownRow[]>(
      () =>
         memberTeams.map((team) => ({
            key: team.id,
            label: team.name,
            leading: <span className="text-sm shrink-0">{team.icon}</span>,
            count: displayedIssues.length,
         })),
      [memberTeams, displayedIssues.length]
   );

   if (isSearching) {
      return (
         <div className="w-full h-full">
            <div className="px-6 mb-6">
               <SearchIssues />
            </div>
         </div>
      );
   }

   if (profileError) {
      return (
         <QueryErrorState
            subject={t('memberProfileData')}
            error={profileError.error}
            onRetry={() => {
               profileQueries.forEach((query) => {
                  if (query.isError) void query.refetch();
               });
            }}
         />
      );
   }

   return (
      <div className="w-full h-full flex flex-col overflow-hidden">
         <IssueFilterBar issues={scopedIssues} />
         <div className="flex-1 min-h-0 w-full flex overflow-hidden">
            {/* Issues */}
            <div className="flex-1 min-w-0 h-full overflow-hidden">
               <GroupedIssuesView
                  issues={displayedIssues}
                  totalIssues={scopedIssues}
                  statuses={statuses}
                  isViewTypeGrid={isViewTypeGrid}
               />
            </div>

            {openPanel === 'insights' && (
               <aside className="hidden lg:flex w-[420px] shrink-0 border-l h-full overflow-hidden bg-container">
                  <InsightsPanel issues={displayedIssues} statuses={statuses} />
               </aside>
            )}

            {/* Profile panel */}
            {openPanel !== 'hidden' && openPanel !== 'insights' && (
               <aside className="hidden lg:flex flex-col w-[340px] shrink-0 border-l h-full overflow-y-auto bg-container">
                  <div className="px-5 pt-5 pb-4 border-b">
                     <div className="flex items-center gap-3">
                        <div className="relative">
                           <Avatar className="size-11">
                              <AvatarImage src={member.avatarUrl} alt={member.name} />
                              <AvatarFallback>{member.name[0]}</AvatarFallback>
                           </Avatar>
                           <span
                              className="border-background absolute -end-0.5 -bottom-0.5 size-3 rounded-full border-2"
                              style={{
                                 backgroundColor:
                                    memberStatusColors[
                                       liveStatus as keyof typeof memberStatusColors
                                    ] ?? memberStatusColors.offline,
                              }}
                           />
                        </div>
                        <div className="min-w-0">
                           <h2 className="text-base font-semibold truncate">{member.name}</h2>
                           <p className="text-xs text-muted-foreground truncate">
                              {member.name} ·{' '}
                              {t(presenceLabel[liveStatus]) ?? presenceLabel.offline}
                           </p>
                        </div>
                     </div>
                  </div>

                  <div className="px-5 py-4 border-b flex flex-col gap-2.5 text-sm">
                     <div className="flex items-start justify-between gap-4">
                        <span className="text-muted-foreground shrink-0">{tCommon('email')}</span>
                        <span className="truncate">{member.email}</span>
                     </div>
                     <div className="flex items-start justify-between gap-4">
                        <span className="text-muted-foreground shrink-0">{t('localTime')}</span>
                        <span>{localTime ?? '—'}</span>
                     </div>
                     <div className="flex items-start justify-between gap-4">
                        <span className="text-muted-foreground shrink-0">{tCommon('joined')}</span>
                        <span>{joinedAgo ?? '—'}</span>
                     </div>
                     <div className="flex items-start justify-between gap-4">
                        <span className="text-muted-foreground shrink-0">{t('role')}</span>
                        <span>{roleLabel(member.role)}</span>
                     </div>
                     <div className="flex items-start justify-between gap-4">
                        <span className="text-muted-foreground shrink-0 pt-0.5">
                           {tCommon('teams')}
                        </span>
                        <div className="flex flex-wrap justify-end gap-1.5">
                           {memberTeams.map((team) => (
                              <span
                                 key={team.id}
                                 className="inline-flex items-center gap-1 text-xs bg-accent rounded-md px-1.5 py-0.5"
                              >
                                 {team.icon} {team.name}
                              </span>
                           ))}
                        </div>
                     </div>
                     <div className="flex items-start justify-between gap-4">
                        <span className="text-muted-foreground shrink-0 pt-0.5">
                           {tCommon('projects')}
                        </span>
                        <div className="flex flex-col items-end gap-1 min-w-0">
                           {memberProjects.slice(0, 4).map((project) => (
                              <span
                                 key={project.id}
                                 className="inline-flex items-center gap-1.5 text-xs min-w-0"
                              >
                                 {renderProjectIcon(
                                    project.icon,
                                    'size-3.5 text-muted-foreground shrink-0'
                                 )}
                                 <span className="truncate max-w-44">{project.name}</span>
                              </span>
                           ))}
                           {memberProjects.length > 4 && (
                              <span className="text-xs text-muted-foreground">
                                 {t('more', { value: memberProjects.length - 4 })}
                              </span>
                           )}
                        </div>
                     </div>
                  </div>

                  <div className="px-5 py-4">
                     <Tabs defaultValue="labels">
                        <TabsList className="h-8 bg-transparent gap-1 p-0">
                           <TabsTrigger value="labels" className="text-xs px-2.5 rounded-full">
                              {tCommon('labels')}
                           </TabsTrigger>
                           <TabsTrigger value="priority" className="text-xs px-2.5 rounded-full">
                              {tCommon('priority')}
                           </TabsTrigger>
                           <TabsTrigger value="projects" className="text-xs px-2.5 rounded-full">
                              {tCommon('projects')}
                           </TabsTrigger>
                           <TabsTrigger value="teams" className="text-xs px-2.5 rounded-full">
                              {tCommon('teams')}
                           </TabsTrigger>
                        </TabsList>
                        <TabsContent value="labels">
                           <BreakdownList rows={labelRows} />
                        </TabsContent>
                        <TabsContent value="priority">
                           <BreakdownList rows={priorityRows} />
                        </TabsContent>
                        <TabsContent value="projects">
                           <BreakdownList rows={projectRows} />
                        </TabsContent>
                        <TabsContent value="teams">
                           <BreakdownList rows={teamRows} />
                        </TabsContent>
                     </Tabs>
                  </div>
               </aside>
            )}
         </div>
      </div>
   );
}
