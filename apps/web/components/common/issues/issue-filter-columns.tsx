'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { createColumnConfigHelper } from '@/components/data-table-filter/core/filters';
import type {
   ColumnOption,
   FilterModel,
   FiltersState,
} from '@/components/data-table-filter/core/types';
import {
   dateFilterFn,
   multiOptionFilterFn,
   numberFilterFn,
   optionFilterFn,
   textFilterFn,
} from '@/components/data-table-filter/lib/filter-fns';
import type { Cycle } from '@/services/cycles.service';
import type { Issue } from '@/mock-data/issues';
import { getPriorityById } from '@/lib/priority-utils';
import { ISSUE_STATUS_TYPES } from '@/lib/issue-grouping';
import type { Translator } from '@/i18n/types';
import { status, Status } from '@/lib/workflow-status';
import type { Project } from '@/mock-data/projects';
import type { ProjectMilestone } from '@/mock-data/project-details';
import { renderProjectIcon } from '@/lib/project-utils';
import type { Member } from '@/services/members.service';
import type { LabelItem } from '@/services/labels.service';
import {
   BarChart3,
   CalendarClock,
   Calculator,
   CircleCheck,
   CircleDashed,
   CircleUserRound,
   FileText,
   Folder,
   Diamond,
   RefreshCcw,
   Tag,
} from 'lucide-react';

/* -------------------------------------------------------------------------- */
/*                                Option lists                                */
/* -------------------------------------------------------------------------- */

const statusOptionsFor = (statuses: Status[]) =>
   statuses.map((item) => ({
      value: item.id,
      label: item.name,
      icon: <item.icon />,
   }));

const statusTypeOptions = (t: Translator<'catalog'>): ColumnOption[] =>
   ISSUE_STATUS_TYPES.map((type) => ({
      value: type,
      label: t(`issueStatusType.${type}`),
      icon: <CircleDashed className="size-4 text-muted-foreground" />,
   }));

const PRIORITY_IDS = ['no-priority', 'urgent', 'high', 'medium', 'low'] as const;

const priorityOptions = (t: Translator<'catalog'>): ColumnOption[] =>
   PRIORITY_IDS.map((id) => {
      const Icon = getPriorityById(id).icon;
      return {
         value: id,
         label: t(`priority.${id}`),
         icon: <Icon className="size-4 text-muted-foreground" />,
      };
   });

function buildLabelOptions(labels: LabelItem[]): ColumnOption[] {
   return labels.map((label) => ({
      value: label.id,
      label: label.name,
      icon: <span className="size-2.5 rounded-full" style={{ backgroundColor: label.color }} />,
   }));
}

function buildAssigneeOptions(members: Member[], t: Translator<'catalog'>): ColumnOption[] {
   return [
      {
         value: 'unassigned',
         label: t('issueFilter.unassigned'),
         icon: <CircleUserRound className="size-4 text-muted-foreground" />,
      },
      ...members.map((member) => ({
         value: member.id,
         label: member.name,
         icon: (
            <Avatar className="size-4">
               <AvatarImage src={member.avatarUrl} alt={member.name} />
               <AvatarFallback>{member.name[0]}</AvatarFallback>
            </Avatar>
         ),
      })),
   ];
}

function buildProjectOptions(projects: Project[], t: Translator<'catalog'>): ColumnOption[] {
   return [
      {
         value: 'no-project',
         label: t('issueFilter.noProject'),
         icon: <Folder className="size-4 text-muted-foreground" />,
      },
      ...projects.map((project) => ({
         value: project.id,
         label: project.name,
         icon: renderProjectIcon(project.icon, 'size-4 text-muted-foreground'),
      })),
   ];
}

function buildCycleOptions(cycles: Cycle[], t: Translator<'catalog'>): ColumnOption[] {
   return [
      {
         value: 'no-cycle',
         label: t('issueFilter.noCycle'),
         icon: <RefreshCcw className="size-4 text-muted-foreground" />,
      },
      ...cycles.map((cycle) => ({
         value: cycle.id,
         label: `${cycle.name} (${t(`cycleStatus.${cycle.status}`)})`,
         icon: <RefreshCcw className="size-4 text-muted-foreground" />,
      })),
   ];
}

function buildMilestoneOptions(
   milestones: ProjectMilestone[],
   t: Translator<'catalog'>
): ColumnOption[] {
   return [
      {
         value: 'no-milestone',
         label: t('issueFilter.noMilestone'),
         icon: <Diamond className="size-4 text-muted-foreground" />,
      },
      ...milestones.map((milestone) => ({
         value: milestone.name,
         label: milestone.name,
         icon: <Diamond className="size-4 text-amber-500" />,
      })),
   ];
}

/* -------------------------------------------------------------------------- */
/*                              Column definitions                            */
/* -------------------------------------------------------------------------- */

/** What each filter compares, by column id. */
const ACCESSORS = {
   title: (issue: Issue) => issue.title,
   identifier: (issue: Issue) => issue.identifier,
   status: (issue: Issue) => issue.status.id,
   statusType: (issue: Issue) => issue.status.category,
   assignee: (issue: Issue) => issue.assignee?.id ?? 'unassigned',
   priority: (issue: Issue) => issue.priority.id,
   estimate: (issue: Issue) => issue.estimate ?? Number.NaN,
   labels: (issue: Issue) => issue.labels.map((label) => label.id),
   project: (issue: Issue) => issue.project?.id ?? '',
   milestone: (issue: Issue) => issue.milestone ?? 'no-milestone',
   cycle: (issue: Issue) => (issue.cycleId === '' ? 'no-cycle' : issue.cycleId),
   dueDate: (issue: Issue) => new Date(issue.dueDate ?? 'invalid'),
   createdAt: (issue: Issue) => new Date(issue.createdAt),
};

const dtf = createColumnConfigHelper<Issue>();

/**
 * Filterable issue columns for the bazza/ui data-table-filter component.
 * Accessors return the raw values the filter functions compare against;
 * `.options()` only feeds the option pickers, so pass live members/projects/
 * cycles to populate those with real data.
 */
export function buildIssueFilterColumns(
   t: Translator<'catalog'>,
   members: Member[] = [],
   projects: Project[] = [],
   cycles: Cycle[] = [],
   labels: LabelItem[] = [],
   statuses: Status[] = status,
   milestones?: ProjectMilestone[]
) {
   return [
      dtf
         .text()
         .id('title')
         .accessor(ACCESSORS.title)
         .displayName(t('issueFilter.title'))
         .icon(FileText)
         .build(),
      dtf
         .text()
         .id('identifier')
         .accessor(ACCESSORS.identifier)
         .displayName(t('issueFilter.id'))
         .icon(FileText)
         .build(),
      dtf
         .option()
         .id('status')
         .accessor(ACCESSORS.status)
         .displayName(t('issueFilter.status'))
         .icon(CircleCheck)
         .options(statusOptionsFor(statuses))
         .build(),
      dtf
         .option()
         .id('statusType')
         .accessor(ACCESSORS.statusType)
         .displayName(t('issueFilter.statusType'))
         .icon(CircleDashed)
         .options(statusTypeOptions(t))
         .build(),
      dtf
         .option()
         .id('assignee')
         .accessor(ACCESSORS.assignee)
         .displayName(t('issueFilter.assignee'))
         .icon(CircleUserRound)
         .options(buildAssigneeOptions(members, t))
         .build(),
      dtf
         .option()
         .id('priority')
         .accessor(ACCESSORS.priority)
         .displayName(t('issueFilter.priority'))
         .icon(BarChart3)
         .options(priorityOptions(t))
         .build(),
      dtf
         .number()
         .id('estimate')
         .accessor(ACCESSORS.estimate)
         .displayName(t('issueFilter.estimate'))
         .icon(Calculator)
         .min(0)
         .build(),
      dtf
         .multiOption()
         .id('labels')
         .accessor(ACCESSORS.labels)
         .displayName(t('issueFilter.labels'))
         .icon(Tag)
         .options(buildLabelOptions(labels))
         .build(),
      dtf
         .option()
         .id('project')
         .accessor(ACCESSORS.project)
         .displayName(t('issueFilter.project'))
         .icon(Folder)
         .options(buildProjectOptions(projects, t))
         .build(),
      ...(milestones === undefined
         ? []
         : [
              dtf
                 .option()
                 .id('milestone')
                 .accessor(ACCESSORS.milestone)
                 .displayName(t('issueFilter.milestone'))
                 .icon(Diamond)
                 .options(buildMilestoneOptions(milestones, t))
                 .build(),
           ]),
      dtf
         .option()
         .id('cycle')
         .accessor(ACCESSORS.cycle)
         .displayName(t('issueFilter.cycle'))
         .icon(RefreshCcw)
         .options(buildCycleOptions(cycles, t))
         .build(),
      dtf
         .date()
         .id('dueDate')
         .accessor(ACCESSORS.dueDate)
         .displayName(t('issueFilter.dueDate'))
         .icon(CalendarClock)
         .build(),
      dtf
         .date()
         .id('createdAt')
         .accessor(ACCESSORS.createdAt)
         .displayName(t('issueFilter.createdDate'))
         .icon(CalendarClock)
         .build(),
   ] as const;
}

/** How the values of a column of the quick filter menu are compared. */
export function issueFilterType(columnId: string) {
   if (columnId === 'labels') return 'multiOption';
   return columnId === 'dueDate' ? 'date' : 'option';
}

/**
 * Applies a bazza/ui FiltersState to a list of issues, honoring the
 * operator of each filter (is / is not / include / exclude / …).
 */
export function applyIssueFilters(
   issues: Issue[],
   filters: FiltersState,
   milestones?: ProjectMilestone[]
): Issue[] {
   if (filters.length === 0) return issues;
   return issues.filter((issue) =>
      filters.every((filter) => {
         if (!Object.hasOwn(ACCESSORS, filter.columnId)) return true;
         if (filter.columnId === 'milestone' && milestones === undefined) return true;

         const value = ACCESSORS[filter.columnId as keyof typeof ACCESSORS](issue);
         switch (filter.type) {
            case 'option':
               return optionFilterFn(String(value ?? ''), filter) ?? true;
            case 'multiOption':
               return multiOptionFilterFn((value as string[]) ?? [], filter) ?? true;
            case 'text':
               return textFilterFn(String(value ?? ''), filter as FilterModel<'text'>) ?? true;
            case 'number':
               if (!Number.isFinite(value as number)) return false;
               return numberFilterFn(value as number, filter as FilterModel<'number'>) ?? true;
            case 'date':
               return dateFilterFn(value as Date, filter as FilterModel<'date'>) ?? true;
            default:
               return true;
         }
      })
   );
}
