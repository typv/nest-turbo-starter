'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import type { Issue } from '@/mock-data/issues';
import type { ProjectMilestone } from '@/mock-data/project-details';
import { sortIssues } from '@/lib/issue-sorting';
import { bucketIssues, bucketIssuesByCycle } from '@/lib/issue-grouping';
import { useCycles } from '@/hooks/queries/use-cycles-query';
import type { Cycle } from '@/mock-data/cycles';
import { priorities } from '@/lib/priority-catalog';
import { Status } from '@/lib/workflow-status';
import { useDisplaySettingsStore } from '@/store/display-settings-store';
import { useFilterStore } from '@/store/filter-store';
import { Box, ChevronDown, Diamond, RefreshCw, User, X } from 'lucide-react';
import { renderProjectIcon } from '@/lib/project-utils';
import { FC, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { GroupIssues, IssueGroupDescriptor } from './group-issues';
import { CustomDragLayer } from './issue-grid';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyIssuesState } from './empty-issues-state';
import { CreateIssueOptions } from '@/store/create-issue-store';
import { useIssuesStore } from '@/store/issues-store';
import {
   getNextIssueFocusId,
   initialIssueSelectionState,
   issueSelectionReducer,
} from '@/lib/issue-selection';
import { useBulkUpdateIssues } from '@/hooks/queries/use-issues-query';
import { useMembers } from '@/hooks/queries/use-members-query';
import type { UpdateIssuePayload } from '@/services/issues.service';
import { IssueBulkToolbar } from './issue-bulk-toolbar';
import { toast } from 'sonner';
import { getBulkIssueStatusOptions } from '@/lib/issue-bulk-status';
import { getBulkIssueAssigneeOptions } from '@/lib/issue-bulk-assignee';
import { useTranslations } from 'use-intl';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';

interface GroupedIssuesViewProps {
   /** Issues to display (after the filter bar has been applied). */
   issues: Issue[];
   /** Same scope of issues, before the filter bar — used for "hidden by filters" counts. */
   totalIssues: Issue[];
   /** Statuses to render when grouping by status (empty groups are skipped unless enabled). */
   statuses: Status[];
   isViewTypeGrid: boolean;
   emptyStateTitle?: string;
   emptyStateSubtitle?: string;
   emptyStateDescription?: string;
   contextOptions?: CreateIssueOptions;
   projectId?: string;
   projectMilestones?: ProjectMilestone[];
}

interface GroupEntry {
   group: IssueGroupDescriptor;
   issues: Issue[];
   /** Count of issues in this group before the filter bar. */
   total: number;
}

const groupByKey = (issues: Issue[], keyOf: (issue: Issue) => string): Map<string, Issue[]> => {
   const map = new Map<string, Issue[]>();
   for (const issue of issues) {
      const key = keyOf(issue);
      map.set(key, [...(map.get(key) ?? []), issue]);
   }
   return map;
};

/** Footer shown when active filters hide issues — "n issues hidden by filters". */
const EMPTY_CYCLES: Cycle[] = [];

function HiddenByFiltersFooter({ hiddenCount }: { hiddenCount: number }) {
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const { clearFilters } = useFilterStore();

   return (
      <div className="flex items-center justify-center gap-3 py-4 text-xs text-muted-foreground">
         <span>
            {t.rich('hiddenCountIssuesHiddenBy', {
               span: (chunks) => <span className="font-medium text-foreground">{chunks}</span>,
               hiddenCount,
            })}
         </span>
         <button
            type="button"
            onClick={clearFilters}
            className="flex items-center gap-1 hover:text-foreground transition-colors"
         >
            {tCommon('clearFilters')}
            <X className="size-3" />
         </button>
      </div>
   );
}

/** Board-only list of columns fully emptied by the active filters ("0 / n"). */
function HiddenColumns({ entries }: { entries: GroupEntry[] }) {
   const t = useTranslations('issues');

   const [open, setOpen] = useState(true);

   return (
      <div className="shrink-0 w-[280px] pt-1">
         <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
         >
            <ChevronDown className={cn('size-3.5 transition-transform', !open && '-rotate-90')} />
            {t('hiddenColumns')}
         </button>
         {open && (
            <div className="flex flex-col gap-1.5 mt-1">
               {entries.map((entry) => (
                  <div
                     key={entry.group.id}
                     className="flex items-center justify-between gap-2 rounded-md border bg-container px-3 h-9"
                  >
                     <div className="flex items-center gap-2 min-w-0">
                        {entry.group.icon}
                        <span className="text-sm truncate">{entry.group.name}</span>
                     </div>
                     <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {entry.total > 0 ? `0 / ${entry.total}` : '0'}
                     </span>
                  </div>
               ))}
            </div>
         )}
      </div>
   );
}

/**
 * Issues grouped according to the Display settings (grouping, ordering,
 * completed visibility, empty groups) — list rows or board columns.
 * Shared by the All/Active/Backlog views and the cycle views.
 *
 * When the filter bar hides issues, a "hidden by filters" footer appears
 * (end of the list / bottom of the board) and, on the board, columns fully
 * emptied by the filters collapse into a "Hidden columns" section.
 */
export const GroupedIssuesView: FC<GroupedIssuesViewProps> = ({
   issues,
   totalIssues,
   statuses,
   isViewTypeGrid,
   emptyStateTitle,
   emptyStateSubtitle,
   emptyStateDescription,
   contextOptions,
   projectId,
   projectMilestones,
}) => {
   const tCatalog = useTranslations('catalog');
   const { priorityLabel } = useCatalogLabels();
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const { grouping, ordering, sortDirection, completedIssues, showEmptyGroups, showEmptyColumns } =
      useDisplaySettingsStore();
   const { filters } = useFilterStore();
   const { isLoading, isInitialized } = useIssuesStore();
   const hasActiveFilters = filters.length > 0;
   const { data: cycles = EMPTY_CYCLES } = useCycles(undefined, {
      requireTeamId: false,
   });

   const groups = useMemo<GroupEntry[]>(() => {
      const hideDone = (list: Issue[]) =>
         completedIssues === 'none'
            ? list.filter(
                 (issue) =>
                    issue.status.category !== 'completed' && issue.status.category !== 'canceled'
              )
            : list;

      const visibleIssues = hideDone(issues);
      const scopeIssues = hideDone(totalIssues);
      const buildStatusGroups = (): GroupEntry[] =>
         statuses.map((statusItem) => ({
            group: {
               id: statusItem.id,
               name: statusItem.name,
               color: statusItem.color,
               icon: <statusItem.icon />,
               groupBy: 'status',
               status: statusItem,
            },
            issues: visibleIssues.filter((issue) => issue.status.id === statusItem.id),
            total: scopeIssues.filter((issue) => issue.status.id === statusItem.id).length,
         }));

      const buildGroups = (): { group: IssueGroupDescriptor; issues: Issue[]; total: number }[] => {
         switch (grouping) {
            case 'assignee': {
               const keyOf = (issue: Issue) => issue.assignee?.id ?? 'no-assignee';
               const totals = groupByKey(scopeIssues, keyOf);
               const visible = groupByKey(visibleIssues, keyOf);
               return [...totals.entries()]
                  .sort((a, b) => b[1].length - a[1].length)
                  .map(([key, totalGroup]) => {
                     const assignee = totalGroup[0].assignee;
                     return {
                        group: {
                           id: key,
                           name: assignee?.name ?? t('noAssignee'),
                           color: '#8f9299',
                           icon: assignee ? (
                              <Avatar className="size-4">
                                 <AvatarImage src={assignee.avatarUrl} alt={assignee.name} />
                                 <AvatarFallback>{assignee.name[0]}</AvatarFallback>
                              </Avatar>
                           ) : (
                              <User className="size-4 text-muted-foreground" />
                           ),
                           groupBy: 'assignee',
                           assignee: assignee ?? null,
                        },
                        issues: visible.get(key) ?? [],
                        total: totalGroup.length,
                     };
                  });
            }
            case 'priority': {
               return priorities.map((priority) => ({
                  group: {
                     id: priority.id,
                     name: priorityLabel(priority),
                     color: '#8f9299',
                     icon: <priority.icon className="size-4 text-muted-foreground" />,
                     groupBy: 'priority',
                     priority,
                  },
                  issues: visibleIssues.filter((issue) => issue.priority.id === priority.id),
                  total: scopeIssues.filter((issue) => issue.priority.id === priority.id).length,
               }));
            }
            case 'project': {
               const keyOf = (issue: Issue) => issue.project?.id ?? 'no-project';
               const totals = groupByKey(scopeIssues, keyOf);
               const visible = groupByKey(visibleIssues, keyOf);
               return [...totals.entries()]
                  .sort((a, b) => b[1].length - a[1].length)
                  .map(([key, totalGroup]) => {
                     const project = totalGroup[0].project;
                     return {
                        group: {
                           id: key,
                           name: project?.name ?? tCommon('noProject'),
                           color: '#8f9299',
                           icon: project ? (
                              renderProjectIcon(project.icon, 'size-4 text-muted-foreground')
                           ) : (
                              <Box className="size-4 text-muted-foreground" />
                           ),
                           groupBy: 'project',
                           project,
                        },
                        issues: visible.get(key) ?? [],
                        total: totalGroup.length,
                     };
                  });
            }
            case 'milestone': {
               if (!projectId || projectMilestones === undefined) {
                  return buildStatusGroups();
               }
               const milestoneGroups = [
                  ...projectMilestones.map((milestone) => ({
                     id: milestone.id,
                     name: milestone.name,
                     value: milestone.name,
                     color: '#d6a43b',
                  })),
                  {
                     id: 'no-milestone',
                     name: tCommon('noMilestone'),
                     value: null,
                     color: '#8f9299',
                  },
               ];
               return milestoneGroups.map((milestone) => {
                  const matches = (issue: Issue) =>
                     milestone.value === null
                        ? !issue.milestone
                        : issue.milestone === milestone.value;
                  return {
                     group: {
                        id: milestone.id,
                        name: milestone.name,
                        color: milestone.color,
                        icon: (
                           <Diamond
                              className={
                                 milestone.value === null
                                    ? 'size-4 text-muted-foreground'
                                    : 'size-4 text-amber-500'
                              }
                           />
                        ),
                        groupBy: 'milestone',
                        projectId,
                        milestone: milestone.value,
                     },
                     issues: visibleIssues.filter(matches),
                     total: scopeIssues.filter(matches).length,
                  };
               });
            }
            case 'cycle': {
               return bucketIssuesByCycle(scopeIssues, visibleIssues, cycles, tCatalog).map(
                  (bucket) => ({
                     group: {
                        id: bucket.id,
                        name: bucket.name,
                        color: bucket.color,
                        icon: (
                           <RefreshCw className="size-4 text-muted-foreground" aria-hidden="true" />
                        ),
                     },
                     issues: bucket.issues,
                     total: bucket.total,
                  })
               );
            }
            case 'label':
            case 'status-type':
            case 'parent': {
               return bucketIssues(scopeIssues, visibleIssues, grouping, tCatalog).map(
                  (bucket) => ({
                     group: {
                        id: bucket.id,
                        name: bucket.name,
                        color: bucket.color,
                        icon: (
                           <span
                              className="size-2.5 rounded-full"
                              style={{ backgroundColor: bucket.color }}
                              aria-hidden="true"
                           />
                        ),
                     },
                     issues: bucket.issues,
                     total: bucket.total,
                  })
               );
            }
            case 'none': {
               return [
                  {
                     group: {
                        id: 'all',
                        name: t('allIssues'),
                        color: '#8f9299',
                        icon: <Box className="size-4 text-muted-foreground" />,
                     },
                     issues: visibleIssues,
                     total: scopeIssues.length,
                  },
               ];
            }
            case 'status':
            default:
               return buildStatusGroups();
         }
      };

      return buildGroups().map((entry) => ({
         ...entry,
         issues: sortIssues(entry.issues, ordering, sortDirection),
      }));
   }, [
      issues,
      totalIssues,
      completedIssues,
      statuses,
      grouping,
      t,
      priorityLabel,
      tCommon,
      projectId,
      projectMilestones,
      cycles,
      tCatalog,
      ordering,
      sortDirection,
   ]);

   const hiddenCount = Math.max(0, totalIssues.length - issues.length);
   const showFooter = hasActiveFilters && hiddenCount > 0;
   const orderedIssueIds = useMemo(
      () => groups.flatMap((entry) => entry.issues.map((issue) => issue.identifier)),
      [groups]
   );
   const [selection, dispatchSelection] = useReducer(
      issueSelectionReducer,
      initialIssueSelectionState
   );
   const [focusedIssueId, setFocusedIssueId] = useState<string | null>(null);
   const issueViewRef = useRef<HTMLDivElement>(null);
   const pointerInsideView = useRef(false);
   const bulkUpdate = useBulkUpdateIssues();
   const visibleSelectedIssueIds = useMemo(
      () => selection.selectedIds.filter((issueId) => orderedIssueIds.includes(issueId)),
      [orderedIssueIds, selection.selectedIds]
   );
   const visibleSelectedIssues = useMemo(() => {
      const selectedIds = new Set(visibleSelectedIssueIds);
      return groups
         .flatMap((entry) => entry.issues)
         .filter((issue) => selectedIds.has(issue.identifier));
   }, [groups, visibleSelectedIssueIds]);
   const membersQuery = useMembers(undefined, visibleSelectedIssueIds.length > 0);
   const bulkAssigneeOptions = useMemo(
      () =>
         membersQuery.isError || membersQuery.isPending
            ? []
            : getBulkIssueAssigneeOptions(
                 visibleSelectedIssues.map((issue) => issue.teamId),
                 membersQuery.data ?? []
              ),
      [membersQuery.data, membersQuery.isError, membersQuery.isPending, visibleSelectedIssues]
   );
   const bulkStatusOptions = useMemo(
      () =>
         getBulkIssueStatusOptions(
            visibleSelectedIssues.map((issue) => issue.teamId),
            statuses
         ),
      [statuses, visibleSelectedIssues]
   );
   const selectedIssueIds = useMemo(
      () => new Set(visibleSelectedIssueIds),
      [visibleSelectedIssueIds]
   );

   useEffect(() => {
      dispatchSelection({ type: 'retain-visible', issueIds: orderedIssueIds });
      setFocusedIssueId((current) =>
         current && orderedIssueIds.includes(current) ? current : null
      );
   }, [orderedIssueIds]);

   const handleToggleSelection = useCallback(
      (issueId: string, extendRange = false) => {
         if (bulkUpdate.isPending) return;
         setFocusedIssueId(issueId);
         if (extendRange) {
            dispatchSelection({
               type: 'extend-range',
               issueId,
               orderedIds: orderedIssueIds,
               fromId: selection.anchorId ?? focusedIssueId ?? issueId,
            });
            return;
         }
         dispatchSelection({ type: 'toggle', issueId, orderedIds: orderedIssueIds });
      },
      [bulkUpdate.isPending, focusedIssueId, orderedIssueIds, selection.anchorId]
   );

   const handleIssueFocus = useCallback((issueId: string) => setFocusedIssueId(issueId), []);

   useEffect(() => {
      const handleKeyDown = (event: KeyboardEvent) => {
         if (event.defaultPrevented || bulkUpdate.isPending) return;

         const target = event.target instanceof HTMLElement ? event.target : null;
         if (
            target?.closest(
               'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="toolbar"], [data-slot="popover-content"], [data-slot="context-menu-content"]'
            )
         ) {
            return;
         }

         const activeElement = document.activeElement;
         const isViewActive =
            pointerInsideView.current ||
            Boolean(activeElement && issueViewRef.current?.contains(activeElement));
         if (!isViewActive) return;

         const key = event.key.toLowerCase();
         if (key === 'x' && focusedIssueId) {
            if (event.repeat) return;
            event.preventDefault();
            if (event.shiftKey) {
               dispatchSelection({
                  type: 'extend-range',
                  issueId: focusedIssueId,
                  orderedIds: orderedIssueIds,
                  fromId: focusedIssueId,
               });
            } else {
               dispatchSelection({
                  type: 'toggle',
                  issueId: focusedIssueId,
                  orderedIds: orderedIssueIds,
               });
            }
            return;
         }

         if ((event.metaKey || event.ctrlKey) && key === 'a') {
            if (orderedIssueIds.length === 0) return;
            event.preventDefault();
            dispatchSelection({ type: 'select-all', issueIds: orderedIssueIds });
            return;
         }

         if (key === 'escape' && selection.selectedIds.length > 0) {
            event.preventDefault();
            dispatchSelection({ type: 'clear' });
            return;
         }

         const isArrowKey = key === 'arrowdown' || key === 'arrowup';
         const direction =
            key === 'arrowdown' || key === 'j'
               ? 'down'
               : key === 'arrowup' || key === 'k'
                 ? 'up'
                 : null;
         if (event.shiftKey && isArrowKey && focusedIssueId) {
            const nextIssueId = getNextIssueFocusId(
               orderedIssueIds,
               focusedIssueId,
               direction === 'down' ? 'down' : 'up'
            );
            if (!nextIssueId) return;
            event.preventDefault();
            dispatchSelection({
               type: 'extend-range',
               issueId: nextIssueId,
               orderedIds: orderedIssueIds,
               fromId: focusedIssueId,
            });
            setFocusedIssueId(nextIssueId);
            return;
         }

         if (direction && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey) {
            const nextIssueId = getNextIssueFocusId(orderedIssueIds, focusedIssueId, direction);
            if (!nextIssueId) return;
            event.preventDefault();
            setFocusedIssueId(nextIssueId);
         }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
   }, [bulkUpdate.isPending, focusedIssueId, orderedIssueIds, selection.selectedIds.length]);

   useEffect(() => {
      if (!focusedIssueId) return;
      const issueElements = issueViewRef.current?.querySelectorAll<HTMLElement>(
         '[data-issue-selection-id]'
      );
      const focusedElement = Array.from(issueElements ?? []).find(
         (element) => element.dataset.issueSelectionId === focusedIssueId
      );
      focusedElement?.scrollIntoView({ block: 'nearest' });
   }, [focusedIssueId]);

   const handleBulkUpdate = useCallback(
      async (data: UpdateIssuePayload) => {
         const identifiers = [...visibleSelectedIssueIds];
         if (identifiers.length === 0) return;

         try {
            const result = await bulkUpdate.mutateAsync({
               identifiers,
               data,
            });
            dispatchSelection({ type: 'retain-visible', issueIds: result.failedIdentifiers });
            if (result.failedIdentifiers.length > 0) {
               toast.error(
                  t('updatedCountIssuesCount2Could', {
                     count: result.succeeded.length,
                     count2: result.failedIdentifiers.length,
                  })
               );
            } else {
               dispatchSelection({ type: 'clear' });
               const updatedField =
                  'statusId' in data
                     ? tCommon('status')
                     : 'assigneeId' in data
                       ? tCommon('assignee')
                       : tCommon('priority');
               toast.success(
                  t('updatedFieldUpdatedForCount', { updatedField, count: result.succeeded.length })
               );
            }
         } catch {
            toast.error(t('couldNotUpdateTheSelected'));
         }
      },
      [bulkUpdate, t, tCommon, visibleSelectedIssueIds]
   );
   const handleBulkPriorityChange = useCallback(
      (priorityId: string) => void handleBulkUpdate({ priorityId }),
      [handleBulkUpdate]
   );
   const handleBulkStatusChange = useCallback(
      (statusId: string) => void handleBulkUpdate({ statusId }),
      [handleBulkUpdate]
   );
   const handleBulkAssigneeChange = useCallback(
      (assigneeId: string | null) => void handleBulkUpdate({ assigneeId }),
      [handleBulkUpdate]
   );

   if (!isInitialized && isLoading) {
      if (isViewTypeGrid) {
         return (
            <div className="flex h-full gap-3 px-4 py-3 overflow-hidden">
               {[1, 2, 3].map((col) => (
                  <div
                     key={col}
                     className="w-80 flex flex-col gap-3 rounded-lg border border-border/40 p-3 bg-muted/20"
                  >
                     <div className="flex items-center justify-between pb-2 border-b border-border/30">
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="size-4 rounded-full" />
                     </div>
                     <div className="flex flex-col gap-2.5">
                        {[1, 2, 3].map((item) => (
                           <div
                              key={item}
                              className="p-3 rounded-md border border-border/30 bg-background/50 space-y-2"
                           >
                              <Skeleton className="h-4 w-3/4" />
                              <div className="flex items-center justify-between pt-1">
                                 <Skeleton className="h-3 w-16" />
                                 <Skeleton className="size-5 rounded-full" />
                              </div>
                           </div>
                        ))}
                     </div>
                  </div>
               ))}
            </div>
         );
      }
      return (
         <div className="flex flex-col gap-2 p-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
               <div
                  key={i}
                  className="flex items-center gap-4 py-2.5 px-3 rounded border border-border/30"
               >
                  <Skeleton className="size-4 rounded-full shrink-0" />
                  <Skeleton className="h-4 w-20 shrink-0" />
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-4 w-24 shrink-0" />
                  <Skeleton className="size-5 rounded-full shrink-0" />
               </div>
            ))}
         </div>
      );
   }

   /* ------------------------------- Board ------------------------------- */
   if (isViewTypeGrid) {
      // With filters on, columns fully emptied by them move to "Hidden columns".
      const boardGroups = hasActiveFilters
         ? groups.filter((entry) => entry.issues.length > 0)
         : groups.filter((entry) => showEmptyColumns || entry.issues.length > 0);
      const hiddenGroups = hasActiveFilters
         ? groups.filter((entry) => entry.issues.length === 0)
         : [];

      return (
         <div
            ref={issueViewRef}
            role="region"
            aria-label={t('issuesBoard')}
            aria-keyshortcuts="ArrowUp ArrowDown J K X Shift+ArrowUp Shift+ArrowDown Control+A Meta+A Escape"
            tabIndex={0}
            className="relative h-full min-h-0 outline-none"
            onMouseEnter={() => {
               pointerInsideView.current = true;
            }}
            onMouseLeave={() => {
               pointerInsideView.current = false;
            }}
         >
            <DndProvider backend={HTML5Backend}>
               <CustomDragLayer />
               <div className="h-full flex flex-col">
                  <div className="flex-1 min-h-0 overflow-x-auto">
                     <div className="flex h-full gap-3 px-2 py-2 min-w-max">
                        {boardGroups.map((entry) => (
                           <GroupIssues
                              key={entry.group.id}
                              group={entry.group}
                              issues={entry.issues}
                              count={entry.issues.length}
                              selectedIssueIds={selectedIssueIds}
                              focusedIssueId={focusedIssueId}
                              selectionDisabled={bulkUpdate.isPending}
                              onToggleSelection={handleToggleSelection}
                              onFocusIssue={handleIssueFocus}
                              contextOptions={contextOptions}
                           />
                        ))}
                        {hiddenGroups.length > 0 && <HiddenColumns entries={hiddenGroups} />}
                        {boardGroups.length === 0 && hiddenGroups.length === 0 && (
                           <div className="flex items-center justify-center w-full min-h-[320px]">
                              <EmptyIssuesState
                                 title={emptyStateTitle ?? t('addIssuesToTheProject')}
                                 subtitle={emptyStateSubtitle ?? t('startBuildingYourProjectBy')}
                                 description={emptyStateDescription ?? t('youCanAlsoAddTeams')}
                                 actionLabel={t('createNewIssue')}
                                 contextOptions={contextOptions}
                                 hasActiveFilters={hasActiveFilters}
                              />
                           </div>
                        )}
                     </div>
                  </div>
                  {showFooter && (
                     <div className="shrink-0 border-t bg-container">
                        <HiddenByFiltersFooter hiddenCount={hiddenCount} />
                     </div>
                  )}
               </div>
            </DndProvider>
            <IssueBulkToolbar
               selectedCount={visibleSelectedIssueIds.length}
               isPending={bulkUpdate.isPending}
               onPriorityChange={handleBulkPriorityChange}
               assignees={bulkAssigneeOptions}
               assigneesLoading={membersQuery.isPending}
               assigneesError={membersQuery.isError}
               onAssigneeChange={handleBulkAssigneeChange}
               onRetryAssignees={() => void membersQuery.refetch()}
               statuses={bulkStatusOptions}
               onStatusChange={handleBulkStatusChange}
               onClear={() => dispatchSelection({ type: 'clear' })}
            />
         </div>
      );
   }

   /* -------------------------------- List ------------------------------- */
   const listGroups = groups.filter((entry) => showEmptyGroups || entry.issues.length > 0);

   return (
      <div
         ref={issueViewRef}
         role="region"
         aria-label={t('issuesList')}
         aria-keyshortcuts="ArrowUp ArrowDown J K X Shift+ArrowUp Shift+ArrowDown Control+A Meta+A Escape"
         tabIndex={0}
         className="relative h-full min-h-0 outline-none"
         onMouseEnter={() => {
            pointerInsideView.current = true;
         }}
         onMouseLeave={() => {
            pointerInsideView.current = false;
         }}
      >
         <DndProvider backend={HTML5Backend}>
            <CustomDragLayer />
            <div className="h-full overflow-y-auto">
               {listGroups.length === 0 && (
                  <div className="flex items-center justify-center w-full min-h-[320px]">
                     <EmptyIssuesState
                        title={emptyStateTitle ?? t('addIssuesToTheProject')}
                        subtitle={emptyStateSubtitle ?? t('startBuildingYourProjectBy')}
                        description={emptyStateDescription ?? t('youCanAlsoAddTeams')}
                        actionLabel={t('createNewIssue')}
                        contextOptions={contextOptions}
                        hasActiveFilters={hasActiveFilters}
                     />
                  </div>
               )}
               {listGroups.map((entry) => (
                  <GroupIssues
                     key={entry.group.id}
                     group={entry.group}
                     issues={entry.issues}
                     count={entry.issues.length}
                     selectedIssueIds={selectedIssueIds}
                     focusedIssueId={focusedIssueId}
                     selectionDisabled={bulkUpdate.isPending}
                     onToggleSelection={handleToggleSelection}
                     onFocusIssue={handleIssueFocus}
                     contextOptions={contextOptions}
                  />
               ))}
               {showFooter && listGroups.length > 0 && (
                  <HiddenByFiltersFooter hiddenCount={hiddenCount} />
               )}
            </div>
         </DndProvider>
         <IssueBulkToolbar
            selectedCount={visibleSelectedIssueIds.length}
            isPending={bulkUpdate.isPending}
            onPriorityChange={handleBulkPriorityChange}
            assignees={bulkAssigneeOptions}
            assigneesLoading={membersQuery.isPending}
            assigneesError={membersQuery.isError}
            onAssigneeChange={handleBulkAssigneeChange}
            onRetryAssignees={() => void membersQuery.refetch()}
            statuses={bulkStatusOptions}
            onStatusChange={handleBulkStatusChange}
            onClear={() => dispatchSelection({ type: 'clear' })}
         />
      </div>
   );
};
