import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { IssueOrderingKey } from '@/lib/issue-sorting';

export type GroupingKey =
   | 'status'
   | 'status-type'
   | 'assignee'
   | 'priority'
   | 'project'
   | 'cycle'
   | 'label'
   | 'parent'
   | 'milestone'
   | 'none';
export type OrderingKey = IssueOrderingKey;
export type CompletedIssuesFilter = 'all' | 'none';

export type DisplayPropertyKey =
   | 'id'
   | 'status'
   | 'priority'
   | 'assignee'
   | 'labels'
   | 'project'
   | 'dueDate'
   | 'milestone'
   | 'links'
   | 'timeInStatus'
   | 'cycle'
   | 'created'
   | 'updated';

export const DISPLAY_PROPERTIES: DisplayPropertyKey[] = [
   'id',
   'status',
   'assignee',
   'priority',
   'project',
   'cycle',
   'dueDate',
   'milestone',
   'labels',
   'links',
   'timeInStatus',
   'created',
   'updated',
];

const DEFAULT_DISPLAY_PROPERTIES: Record<DisplayPropertyKey, boolean> = {
   id: true,
   status: true,
   priority: true,
   assignee: true,
   labels: true,
   project: true,
   dueDate: false,
   milestone: false,
   links: false,
   timeInStatus: false,
   cycle: false,
   created: true,
   updated: false,
};

interface DisplaySettingsState {
   grouping: GroupingKey;
   ordering: OrderingKey;
   sortDirection: 'asc' | 'desc';
   orderCompletedByRecency: boolean;
   completedIssues: CompletedIssuesFilter;
   showSubIssues: boolean;
   nestedSubIssues: boolean;
   showEmptyGroups: boolean;
   showEmptyColumns: boolean;
   displayProperties: Record<DisplayPropertyKey, boolean>;

   setGrouping: (grouping: GroupingKey) => void;
   setOrdering: (ordering: OrderingKey) => void;
   setSortDirection: (direction: 'asc' | 'desc') => void;
   toggleSortDirection: () => void;
   setOrderCompletedByRecency: (value: boolean) => void;
   setCompletedIssues: (value: CompletedIssuesFilter) => void;
   setShowSubIssues: (value: boolean) => void;
   setNestedSubIssues: (value: boolean) => void;
   setShowEmptyGroups: (value: boolean) => void;
   setShowEmptyColumns: (value: boolean) => void;
   toggleDisplayProperty: (key: DisplayPropertyKey) => void;
   setDisplaySettings: (settings: Partial<DisplaySettingsState>) => void;
   resetDisplaySettings: () => void;
}

const DEFAULTS = {
   grouping: 'status' as GroupingKey,
   ordering: 'priority' as OrderingKey,
   sortDirection: 'asc' as 'asc' | 'desc',
   orderCompletedByRecency: false,
   completedIssues: 'all' as CompletedIssuesFilter,
   showSubIssues: true,
   nestedSubIssues: false,
   showEmptyGroups: false,
   showEmptyColumns: false,
   displayProperties: DEFAULT_DISPLAY_PROPERTIES,
};

/**
 * View display settings (Linear's "Display" popover): grouping, ordering,
 * completed-issue visibility and per-row display properties.
 * Persisted to localStorage.
 */
export const useDisplaySettingsStore = create<DisplaySettingsState>()(
   persist(
      (set) => ({
         ...DEFAULTS,

         setGrouping: (grouping) => set({ grouping }),
         setOrdering: (ordering) => set({ ordering }),
         setSortDirection: (sortDirection) => set({ sortDirection }),
         toggleSortDirection: () =>
            set((state) => ({
               sortDirection: state.sortDirection === 'asc' ? 'desc' : 'asc',
            })),
         setOrderCompletedByRecency: (orderCompletedByRecency) => set({ orderCompletedByRecency }),
         setCompletedIssues: (completedIssues) => set({ completedIssues }),
         setShowSubIssues: (showSubIssues) => set({ showSubIssues }),
         setNestedSubIssues: (nestedSubIssues) => set({ nestedSubIssues }),
         setShowEmptyGroups: (showEmptyGroups) => set({ showEmptyGroups }),
         setShowEmptyColumns: (showEmptyColumns) => set({ showEmptyColumns }),
         setDisplaySettings: (settings) => set((state) => ({ ...state, ...settings })),
         toggleDisplayProperty: (key) =>
            set((state) => ({
               displayProperties: {
                  ...state.displayProperties,
                  [key]: !state.displayProperties[key],
               },
            })),
         resetDisplaySettings: () => set({ ...DEFAULTS }),
      }),
      {
         name: 'display-settings',
         storage: createJSONStorage(() => localStorage),
      }
   )
);
