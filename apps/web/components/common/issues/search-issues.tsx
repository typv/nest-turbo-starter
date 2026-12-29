'use client';

import { useSearchStore } from '@/store/search-store';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { IssueLine } from './issue-line';
import { useBulkUpdateIssues, useIssues } from '@/hooks/queries/use-issues-query';
import { useMembers } from '@/hooks/queries/use-members-query';
import { initialIssueSelectionState, issueSelectionReducer } from '@/lib/issue-selection';
import { IssueBulkToolbar } from './issue-bulk-toolbar';
import { toast } from 'sonner';
import QueryErrorState from '@/components/common/query-error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { getBulkIssueAssigneeOptions } from '@/lib/issue-bulk-assignee';
import type { UpdateIssuePayload } from '@/services/issues.service';
import { useTranslations } from 'use-intl';

export function SearchIssues() {
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const { data: serverIssues = [], isPending, isError, error, refetch } = useIssues();
   const { searchQuery, isSearchOpen } = useSearchStore();
   const [selection, dispatchSelection] = useReducer(
      issueSelectionReducer,
      initialIssueSelectionState
   );
   const [focusedIssueId, setFocusedIssueId] = useState<string | null>(null);
   const resultsRef = useRef<HTMLDivElement>(null);
   const pointerInsideResults = useRef(false);
   const bulkUpdate = useBulkUpdateIssues();

   const issues = serverIssues;

   const searchResults = useMemo(() => {
      const query = searchQuery.trim().toLowerCase();
      if (query === '') return [];
      return issues.filter(
         (issue) =>
            issue.title.toLowerCase().includes(query) ||
            issue.identifier.toLowerCase().includes(query)
      );
   }, [issues, searchQuery]);

   const orderedIssueIds = useMemo(
      () => searchResults.map((issue) => issue.identifier),
      [searchResults]
   );
   const selectedIssueIds = useMemo(
      () => new Set(selection.selectedIds.filter((id) => orderedIssueIds.includes(id))),
      [orderedIssueIds, selection.selectedIds]
   );
   const selectedIssues = useMemo(
      () => searchResults.filter((issue) => selectedIssueIds.has(issue.identifier)),
      [searchResults, selectedIssueIds]
   );
   const membersQuery = useMembers(undefined, selectedIssueIds.size > 0);
   const bulkAssigneeOptions = useMemo(
      () =>
         membersQuery.isError || membersQuery.isPending
            ? []
            : getBulkIssueAssigneeOptions(
                 selectedIssues.map((issue) => issue.teamId),
                 membersQuery.data ?? []
              ),
      [membersQuery.data, membersQuery.isError, membersQuery.isPending, selectedIssues]
   );

   useEffect(() => {
      dispatchSelection({
         type: 'retain-visible',
         issueIds: isSearchOpen ? orderedIssueIds : [],
      });
      setFocusedIssueId((current) =>
         current && isSearchOpen && orderedIssueIds.includes(current) ? current : null
      );
   }, [isSearchOpen, orderedIssueIds]);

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
         const isResultsActive =
            pointerInsideResults.current ||
            Boolean(activeElement && resultsRef.current?.contains(activeElement));
         if (!isResultsActive) return;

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

         if (event.shiftKey && (key === 'arrowdown' || key === 'arrowup') && focusedIssueId) {
            const currentIndex = orderedIssueIds.indexOf(focusedIssueId);
            const nextIssueId = orderedIssueIds[currentIndex + (key === 'arrowdown' ? 1 : -1)];
            if (currentIndex < 0 || !nextIssueId) return;
            event.preventDefault();
            dispatchSelection({
               type: 'extend-range',
               issueId: nextIssueId,
               orderedIds: orderedIssueIds,
               fromId: focusedIssueId,
            });
            setFocusedIssueId(nextIssueId);
         }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
   }, [bulkUpdate.isPending, focusedIssueId, orderedIssueIds, selection.selectedIds.length]);

   useEffect(() => {
      if (!focusedIssueId) return;
      const issueElements = resultsRef.current?.querySelectorAll<HTMLElement>(
         '[data-issue-selection-id]'
      );
      const focusedElement = Array.from(issueElements ?? []).find(
         (element) => element.dataset.issueSelectionId === focusedIssueId
      );
      focusedElement?.scrollIntoView({ block: 'nearest' });
   }, [focusedIssueId]);

   const handleBulkUpdate = useCallback(
      async (data: UpdateIssuePayload) => {
         const identifiers = [...selectedIssueIds];
         if (identifiers.length === 0) return;

         try {
            const result = await bulkUpdate.mutateAsync({ identifiers, data });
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
                  'assigneeId' in data ? tCommon('assignee') : tCommon('priority');
               toast.success(
                  t('updatedFieldUpdatedForCount', { updatedField, count: result.succeeded.length })
               );
            }
         } catch {
            toast.error(t('couldNotUpdateTheSelected'));
         }
      },
      [bulkUpdate, selectedIssueIds, t, tCommon]
   );
   const handleBulkPriorityChange = useCallback(
      (priorityId: string) => void handleBulkUpdate({ priorityId }),
      [handleBulkUpdate]
   );
   const handleBulkAssigneeChange = useCallback(
      (assigneeId: string | null) => void handleBulkUpdate({ assigneeId }),
      [handleBulkUpdate]
   );

   if (!isSearchOpen) {
      return null;
   }

   return (
      <div className="w-full">
         {searchQuery.trim() !== '' && (
            <div>
               {isError ? (
                  <div className="mt-4">
                     <QueryErrorState
                        subject={t('issueSearchResults')}
                        error={error}
                        onRetry={refetch}
                     />
                  </div>
               ) : isPending ? (
                  <div
                     className="mt-4 flex flex-col gap-2 rounded-md border p-4"
                     aria-label={t('loadingIssueSearchResults')}
                  >
                     {[1, 2, 3].map((item) => (
                        <Skeleton key={item} className="h-11 w-full" />
                     ))}
                  </div>
               ) : searchResults.length > 0 ? (
                  <div className="border rounded-md mt-4">
                     <div className="relative" ref={resultsRef}>
                        <div
                           role="region"
                           aria-label={t('issueSearchResults2')}
                           aria-keyshortcuts="X Shift+ArrowUp Shift+ArrowDown Control+A Meta+A Escape"
                           tabIndex={0}
                           className="outline-none"
                           onMouseEnter={() => {
                              pointerInsideResults.current = true;
                           }}
                           onMouseLeave={() => {
                              pointerInsideResults.current = false;
                           }}
                        >
                           <div className="py-2 px-4 border-b bg-muted/50">
                              <h3 className="text-sm font-medium">
                                 {t('resultsCount', { count: searchResults.length })}
                              </h3>
                           </div>
                           <div className="divide-y">
                              {searchResults.map((issue) => (
                                 <IssueLine
                                    key={issue.id}
                                    issue={issue}
                                    layoutId={false}
                                    isSelected={selectedIssueIds.has(issue.identifier)}
                                    isFocused={focusedIssueId === issue.identifier}
                                    selectionDisabled={bulkUpdate.isPending}
                                    onToggleSelection={handleToggleSelection}
                                    onFocusIssue={handleIssueFocus}
                                 />
                              ))}
                           </div>
                        </div>
                        <IssueBulkToolbar
                           selectedCount={selectedIssueIds.size}
                           isPending={bulkUpdate.isPending}
                           onPriorityChange={handleBulkPriorityChange}
                           assignees={bulkAssigneeOptions}
                           assigneesLoading={membersQuery.isPending}
                           assigneesError={membersQuery.isError}
                           onAssigneeChange={handleBulkAssigneeChange}
                           onRetryAssignees={() => void membersQuery.refetch()}
                           onClear={() => dispatchSelection({ type: 'clear' })}
                        />
                     </div>
                  </div>
               ) : (
                  <div className="text-center py-8 text-muted-foreground">
                     {t('noResultsFoundForSearch', { searchQuery })}
                  </div>
               )}
            </div>
         )}
      </div>
   );
}
