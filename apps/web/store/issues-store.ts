import type { Issue } from '@/mock-data/issues';
import type { Priority } from '@/lib/priority-catalog';
import type { Project } from '@/mock-data/projects';
import type { Status } from '@/lib/workflow-status';
import type { User } from '@/mock-data/users';
import {
   deleteIssue as apiDeleteIssue,
   fetchIssues as apiFetchIssues,
   IssueFilterParams,
   updateIssue as apiUpdateIssue,
   UpdateIssuePayload,
} from '@/lib/api/issues';
import { issueKeys, projectKeys } from '@/hooks/queries/keys';
import { getQueryClient } from '@/providers/query-provider';
import { groupIssuesByStatus } from '@/lib/issue-grouping';
import { applyOptimisticIssueUpdate } from '@/lib/issue-list-cache';
import { create } from 'zustand';
import { toast } from 'sonner';
import { storeText } from '@/i18n/store-text';

interface FilterOptions {
   status?: string[];
   assignee?: string[];
   priority?: string[];
   labels?: string[];
   project?: string[];
   cycle?: string[];
   statusType?: string[];
}

interface IssuesState {
   // Data
   issues: Issue[];
   issuesByStatus: Record<string, Issue[]>;
   isLoading: boolean;
   isInitialized: boolean;
   error: string | null;

   //
   getAllIssues: () => Issue[];
   initIssues: (params?: IssueFilterParams) => Promise<void>;

   // Actions
   addIssue: (issue: Issue) => Promise<void>;
   updateIssue: (id: string, updatedIssue: Partial<Issue>) => Promise<void>;
   deleteIssue: (id: string) => Promise<void>;

   // Filters
   filterByStatus: (statusId: string) => Issue[];
   filterByPriority: (priorityId: string) => Issue[];
   filterByAssignee: (userId: string | null) => Issue[];
   filterByLabel: (labelId: string) => Issue[];
   filterByProject: (projectId: string) => Issue[];
   filterByCycle: (cycleId: string) => Issue[];
   searchIssues: (query: string) => Issue[];
   filterIssues: (filters: FilterOptions) => Issue[];

   // Status management
   updateIssueStatus: (issueId: string, newStatus: Status) => void;

   // Priority management
   updateIssuePriority: (issueId: string, newPriority: Priority) => void;

   // Assignee management
   updateIssueAssignee: (issueId: string, newAssignee: User | null) => void;

   // Project management
   updateIssueProject: (issueId: string, newProject: Project | undefined) => void;

   // Utility functions
   getIssueById: (id: string) => Issue | undefined;
}

/** Updates awaiting the server; lists are refetched once, after the last one settles. */
let pendingIssueUpdates = 0;

export const useIssuesStore = create<IssuesState>((set, get) => ({
   issues: [],
   issuesByStatus: {},
   isLoading: false,
   isInitialized: false,
   error: null,

   //
   getAllIssues: () => get().issues,

   initIssues: async (params?: IssueFilterParams) => {
      try {
         set({ isLoading: true });
         const fetchedIssues = await apiFetchIssues(params);
         const list = fetchedIssues ?? [];
         const sorted = list.sort((a, b) => b.rank.localeCompare(a.rank));
         set({
            issues: sorted,
            issuesByStatus: groupIssuesByStatus(sorted),
            isInitialized: true,
            isLoading: false,
            error: null,
         });
      } catch (err) {
         console.error('Could not fetch issues from API:', err);
         set({
            isInitialized: true,
            isLoading: false,
            error: err instanceof Error ? err.message : storeText('couldNotLoadIssues'),
         });
      }
   },

   // Actions with Optimistic Updates
   addIssue: async (issue: Issue) => {
      // Local optimistic UI update only. Callers are responsible for persisting
      // the issue to the backend themselves (e.g. via useCreateIssue) before
      // calling this — see create-new-issue/index.tsx.
      set((state) => {
         const newIssues = [issue, ...state.issues];
         return {
            issues: newIssues,
            issuesByStatus: groupIssuesByStatus(newIssues),
         };
      });
   },

   updateIssue: async (id: string, updatedIssue: Partial<Issue>) => {
      // 1. Optimistic update
      const previousIssues = get().issues;
      const targetIssue = previousIssues.find((i) => i.id === id || i.identifier === id);
      const identifier = targetIssue?.identifier || id;

      set((state) => {
         const newIssues = state.issues.map((issue) =>
            issue.id === id || issue.identifier === id ? { ...issue, ...updatedIssue } : issue
         );

         return {
            issues: newIssues,
            issuesByStatus: groupIssuesByStatus(newIssues),
         };
      });

      // Board/list views render the React Query lists, so the change must land there too.
      const queryClient = getQueryClient();
      pendingIssueUpdates += 1;
      const rollbackLists = await applyOptimisticIssueUpdate(queryClient, id, updatedIssue);

      // 2. Async API Sync
      try {
         const payload: UpdateIssuePayload = {};
         if (updatedIssue.title !== undefined) payload.title = updatedIssue.title;
         if (updatedIssue.description !== undefined) payload.description = updatedIssue.description;
         if (updatedIssue.status !== undefined) {
            payload.statusId = updatedIssue.status.id;
         }
         if (updatedIssue.priority !== undefined) payload.priorityId = updatedIssue.priority.id;
         if (updatedIssue.assignee !== undefined)
            payload.assigneeId = updatedIssue.assignee?.id ?? null;
         if (updatedIssue.cycleId !== undefined) payload.cycleId = updatedIssue.cycleId;
         // `project: undefined` means "remove from project", so check for the key itself.
         if ('project' in updatedIssue) payload.projectId = updatedIssue.project?.id ?? null;
         if (updatedIssue.labels !== undefined)
            payload.labelIds = updatedIssue.labels.map((l) => l.id);
         if (updatedIssue.rank !== undefined) payload.rank = updatedIssue.rank;
         if (updatedIssue.dueDate !== undefined) payload.dueDate = updatedIssue.dueDate;
         if (updatedIssue.milestone !== undefined) payload.milestone = updatedIssue.milestone;

         const updated = await apiUpdateIssue(identifier, payload);
         queryClient.invalidateQueries({ queryKey: issueKeys.detail(updated.identifier) });
         queryClient.invalidateQueries({ queryKey: issueKeys.activity(updated.identifier) });
      } catch (err) {
         console.error(`Failed to update issue ${identifier} on API:`, err);
         rollbackLists();
         set({
            issues: previousIssues,
            issuesByStatus: groupIssuesByStatus(previousIssues),
            error: err instanceof Error ? err.message : storeText('couldNotUpdateIssue'),
         });
         toast.error(err instanceof Error ? err.message : storeText('couldNotUpdateIssue'));
      } finally {
         pendingIssueUpdates -= 1;
         // Refetching while another update is in flight would briefly undo it on screen.
         if (pendingIssueUpdates === 0) {
            queryClient.invalidateQueries({ queryKey: issueKeys.lists() });
            queryClient.invalidateQueries({ queryKey: issueKeys.facets() });
            queryClient.invalidateQueries({ queryKey: projectKeys.all });
         }
      }
   },

   deleteIssue: async (id: string) => {
      const previousIssues = get().issues;
      const targetIssue = get().issues.find((i) => i.id === id || i.identifier === id);
      const identifier = targetIssue?.identifier || id;

      set((state) => {
         const newIssues = state.issues.filter(
            (issue) => issue.id !== id && issue.identifier !== id
         );
         return {
            issues: newIssues,
            issuesByStatus: groupIssuesByStatus(newIssues),
         };
      });

      try {
         await apiDeleteIssue(identifier);
         getQueryClient().invalidateQueries({ queryKey: issueKeys.lists() });
         getQueryClient().invalidateQueries({ queryKey: issueKeys.facets() });
         getQueryClient().invalidateQueries({ queryKey: projectKeys.all });
         getQueryClient().removeQueries({ queryKey: issueKeys.detail(identifier) });
      } catch (err) {
         console.error(`Failed to delete issue ${identifier} on API:`, err);
         set({
            issues: previousIssues,
            issuesByStatus: groupIssuesByStatus(previousIssues),
            error: err instanceof Error ? err.message : storeText('couldNotDeleteIssue'),
         });
         toast.error(err instanceof Error ? err.message : storeText('couldNotDeleteIssue'));
      }
   },

   // Filters
   filterByStatus: (statusId: string) => {
      return get().issues.filter((issue) => issue.status.id === statusId);
   },

   filterByPriority: (priorityId: string) => {
      return get().issues.filter((issue) => issue.priority.id === priorityId);
   },

   filterByAssignee: (userId: string | null) => {
      if (userId === null) {
         return get().issues.filter((issue) => issue.assignee === null);
      }
      return get().issues.filter((issue) => issue.assignee?.id === userId);
   },

   filterByLabel: (labelId: string) => {
      return get().issues.filter((issue) => issue.labels.some((label) => label.id === labelId));
   },

   filterByProject: (projectId: string) => {
      return get().issues.filter((issue) => issue.project?.id === projectId);
   },

   filterByCycle: (cycleId: string) => {
      return get().issues.filter((issue) => issue.cycleId === cycleId);
   },

   searchIssues: (query: string) => {
      const lowerCaseQuery = query.toLowerCase();
      return get().issues.filter(
         (issue) =>
            issue.title.toLowerCase().includes(lowerCaseQuery) ||
            issue.identifier.toLowerCase().includes(lowerCaseQuery)
      );
   },

   filterIssues: (filters: FilterOptions) => {
      let filteredIssues = get().issues;

      // Filter by status
      if (filters.status && filters.status.length > 0) {
         filteredIssues = filteredIssues.filter((issue) =>
            filters.status!.includes(issue.status.id)
         );
      }

      // Filter by assignee
      if (filters.assignee && filters.assignee.length > 0) {
         filteredIssues = filteredIssues.filter((issue) => {
            if (filters.assignee!.includes('unassigned')) {
               if (issue.assignee === null) {
                  return true;
               }
            }
            return issue.assignee && filters.assignee!.includes(issue.assignee.id);
         });
      }

      // Filter by priority
      if (filters.priority && filters.priority.length > 0) {
         filteredIssues = filteredIssues.filter((issue) =>
            filters.priority!.includes(issue.priority.id)
         );
      }

      // Filter by labels
      if (filters.labels && filters.labels.length > 0) {
         filteredIssues = filteredIssues.filter((issue) =>
            issue.labels.some((label) => filters.labels!.includes(label.id))
         );
      }

      // Filter by project
      if (filters.project && filters.project.length > 0) {
         filteredIssues = filteredIssues.filter(
            (issue) => issue.project && filters.project!.includes(issue.project.id)
         );
      }

      // Filter by cycle
      if (filters.cycle && filters.cycle.length > 0) {
         filteredIssues = filteredIssues.filter((issue) => {
            if (filters.cycle!.includes('no-cycle') && issue.cycleId === '') {
               return true;
            }
            return filters.cycle!.includes(issue.cycleId);
         });
      }

      // Filter by status type (status category)
      if (filters.statusType && filters.statusType.length > 0) {
         filteredIssues = filteredIssues.filter((issue) =>
            filters.statusType!.includes(issue.status.category)
         );
      }

      return filteredIssues;
   },

   // Status management
   updateIssueStatus: (issueId: string, newStatus: Status) => {
      get().updateIssue(issueId, { status: newStatus });
   },

   // Priority management
   updateIssuePriority: (issueId: string, newPriority: Priority) => {
      get().updateIssue(issueId, { priority: newPriority });
   },

   // Assignee management
   updateIssueAssignee: (issueId: string, newAssignee: User | null) => {
      get().updateIssue(issueId, { assignee: newAssignee });
   },

   // Project management
   updateIssueProject: (issueId: string, newProject: Project | undefined) => {
      get().updateIssue(issueId, { project: newProject });
   },

   // Utility functions
   getIssueById: (id: string) => {
      return get().issues.find((issue) => issue.id === id || issue.identifier === id);
   },
}));
