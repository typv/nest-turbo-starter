import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { ProjectGroupingKey } from '@/lib/project-grouping';

/* Linear-style display settings for the Projects page (3 view types). */

export type ProjectsViewType = 'timeline' | 'board' | 'list';
export type ProjectsTab = 'all' | 'active';
export type ProjectsGrouping = ProjectGroupingKey;
export type ProjectsOrdering =
   | 'start-date'
   | 'target-date'
   | 'title'
   | 'priority'
   | 'status'
   | 'health';
export type ClosedProjectsFilter = 'all' | 'hide';

export type ProjectDisplayPropertyKey =
   | 'milestones'
   | 'priority'
   | 'status'
   | 'health'
   | 'lead'
   | 'members'
   | 'startDate'
   | 'targetDate'
   | 'issues'
   | 'labels'
   | 'dependencies'
   | 'created'
   | 'updated'
   | 'completed';

export const PROJECT_DISPLAY_PROPERTIES: ProjectDisplayPropertyKey[] = [
   'milestones',
   'priority',
   'status',
   'health',
   'lead',
   'members',
   'startDate',
   'targetDate',
   'issues',
   'labels',
   'dependencies',
   'created',
   'updated',
   'completed',
];

const DEFAULT_PROPERTIES: Record<ProjectDisplayPropertyKey, boolean> = {
   milestones: false,
   priority: true,
   status: true,
   health: true,
   lead: true,
   members: false,
   startDate: false,
   targetDate: true,
   issues: true,
   labels: false,
   dependencies: true,
   created: false,
   updated: false,
   completed: false,
};

interface ProjectsDisplayState {
   /** View type per tab — All projects defaults to list, Active to timeline. */
   viewTypes: Record<ProjectsTab, ProjectsViewType>;
   grouping: ProjectsGrouping;
   ordering: ProjectsOrdering;
   closedProjects: ClosedProjectsFilter;
   /** List/board: render groups (columns) with no project. */
   showEmptyGroups: boolean;
   /** Timeline: show the sticky project list on the left. */
   showProjectList: boolean;
   /** Timeline: show week-start day numbers under the month scale. */
   showWeekNumbers: boolean;
   displayProperties: Record<ProjectDisplayPropertyKey, boolean>;

   setViewType: (tab: ProjectsTab, viewType: ProjectsViewType) => void;
   setGrouping: (grouping: ProjectsGrouping) => void;
   setOrdering: (ordering: ProjectsOrdering) => void;
   setClosedProjects: (value: ClosedProjectsFilter) => void;
   setShowEmptyGroups: (value: boolean) => void;
   setShowProjectList: (value: boolean) => void;
   setShowWeekNumbers: (value: boolean) => void;
   toggleDisplayProperty: (key: ProjectDisplayPropertyKey) => void;
   resetDisplaySettings: () => void;
}

const DEFAULTS = {
   viewTypes: { all: 'list', active: 'timeline' } as Record<ProjectsTab, ProjectsViewType>,
   grouping: 'team' as ProjectsGrouping,
   ordering: 'start-date' as ProjectsOrdering,
   closedProjects: 'all' as ClosedProjectsFilter,
   showEmptyGroups: false,
   showProjectList: true,
   showWeekNumbers: false,
   displayProperties: DEFAULT_PROPERTIES,
};

export const useProjectsDisplayStore = create<ProjectsDisplayState>()(
   persist(
      (set) => ({
         ...DEFAULTS,

         setViewType: (tab, viewType) =>
            set((state) => ({ viewTypes: { ...state.viewTypes, [tab]: viewType } })),
         setGrouping: (grouping) => set({ grouping }),
         setOrdering: (ordering) => set({ ordering }),
         setClosedProjects: (closedProjects) => set({ closedProjects }),
         setShowEmptyGroups: (showEmptyGroups) => set({ showEmptyGroups }),
         setShowProjectList: (showProjectList) => set({ showProjectList }),
         setShowWeekNumbers: (showWeekNumbers) => set({ showWeekNumbers }),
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
         name: 'projects-display-settings-v2',
         version: 1,
         migrate: (persistedState) => {
            const state = persistedState as Partial<ProjectsDisplayState>;
            return {
               ...DEFAULTS,
               ...state,
               displayProperties: {
                  ...DEFAULT_PROPERTIES,
                  ...state.displayProperties,
               },
            };
         },
         storage: createJSONStorage(() => localStorage),
      }
   )
);

/** Read-only timestamp columns shown in the project list when enabled. */
export const PROJECT_TIMESTAMP_COLUMNS = [
   { key: 'created', field: 'createdAt' },
   { key: 'updated', field: 'updatedAt' },
   { key: 'completed', field: 'completedAt' },
] as const;
