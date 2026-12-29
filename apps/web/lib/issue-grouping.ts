import type { Translator } from '../i18n/types';
import type { Issue } from '@/mock-data/issues';

export function groupIssuesByStatus(issues: Issue[]): Record<string, Issue[]> {
   return issues.reduce<Record<string, Issue[]>>((acc, issue) => {
      const statusId = issue.status.id;
      (acc[statusId] ??= []).push(issue);
      return acc;
   }, {});
}

/** Groupings computed purely from issue fields (no catalog lookups). */
export type DerivedIssueGrouping = 'label' | 'status-type' | 'parent';

export interface IssueBucket {
   id: string;
   name: string;
   color: string;
   issues: Issue[];
   /** Issues in this group before the filter bar is applied. */
   total: number;
}

const NEUTRAL = '#8f9299';
export const ISSUE_STATUS_TYPES = [
   'triage',
   'backlog',
   'unstarted',
   'started',
   'completed',
   'canceled',
] as const;

interface KeyRef {
   id: string;
   name: string;
   color: string;
}

function keysOf(
   issue: Issue,
   grouping: DerivedIssueGrouping,
   byId: Map<string, Issue>,
   t: Translator<'catalog'>
): KeyRef[] {
   if (grouping === 'label') {
      return issue.labels.length > 0
         ? issue.labels.map((label) => ({ id: label.id, name: label.name, color: label.color }))
         : [{ id: 'no-label', name: t('group.noLabel'), color: NEUTRAL }];
   }
   if (grouping === 'status-type') {
      const type = ISSUE_STATUS_TYPES.find((entry) => entry === issue.status.category);
      const name = type ? t(`issueStatusType.${type}`) : issue.status.category;
      return [{ id: issue.status.category, name, color: NEUTRAL }];
   }
   const parent = issue.parentIssueId ? byId.get(issue.parentIssueId) : undefined;
   if (!issue.parentIssueId)
      return [{ id: 'no-parent', name: t('group.noParent'), color: NEUTRAL }];
   return [
      {
         id: issue.parentIssueId,
         name: parent ? `${parent.identifier} ${parent.title}` : t('group.parentNotInView'),
         color: NEUTRAL,
      },
   ];
}

const TRAILING = new Set(['no-label', 'no-parent']);

/**
 * Buckets issues for label (multi-valued), status-type, and parent-issue
 * groupings. Groups come from the unfiltered scope so filtered-out groups keep
 * their totals; "No …" groups sort last.
 */
export function bucketIssues(
   scope: Issue[],
   visible: Issue[],
   grouping: DerivedIssueGrouping,
   t: Translator<'catalog'>
): IssueBucket[] {
   const byId = new Map(scope.map((issue) => [issue.id, issue]));
   const buckets = new Map<string, IssueBucket>();
   const add = (issue: Issue, field: 'issues' | 'total') => {
      for (const key of keysOf(issue, grouping, byId, t)) {
         const bucket = buckets.get(key.id) ?? { ...key, issues: [], total: 0 };
         if (field === 'issues') bucket.issues.push(issue);
         else bucket.total += 1;
         buckets.set(key.id, bucket);
      }
   };
   scope.forEach((issue) => add(issue, 'total'));
   visible.forEach((issue) => add(issue, 'issues'));

   const order = (bucket: IssueBucket) =>
      grouping === 'status-type'
         ? ISSUE_STATUS_TYPES.findIndex((type) => type === bucket.id)
         : TRAILING.has(bucket.id)
           ? Number.MAX_SAFE_INTEGER
           : 0;
   return [...buckets.values()].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
}

export interface CycleRef {
   id: string;
   number: number;
   name: string;
   startDate: string;
}

/**
 * Buckets issues by cycle in chronological order (start date, then number),
 * with "No cycle" last. A cycle missing from the catalog keeps its own group.
 */
export function bucketIssuesByCycle(
   scope: Issue[],
   visible: Issue[],
   cycles: CycleRef[],
   t: Translator<'catalog'>
): IssueBucket[] {
   const catalog = new Map(cycles.map((cycle) => [cycle.id, cycle]));
   const buckets = new Map<string, IssueBucket>();
   const bucketFor = (issue: Issue) => {
      const id = issue.cycleId || 'no-cycle';
      const cycle = catalog.get(id);
      const name = !issue.cycleId
         ? t('group.noCycle')
         : cycle
           ? cycle.name || t('group.cycle', { number: cycle.number })
           : t('group.unknownCycle');
      const bucket = buckets.get(id) ?? { id, name, color: NEUTRAL, issues: [], total: 0 };
      buckets.set(id, bucket);
      return bucket;
   };
   scope.forEach((issue) => (bucketFor(issue).total += 1));
   visible.forEach((issue) => bucketFor(issue).issues.push(issue));

   const rank = (bucket: IssueBucket): [number, string, number] => {
      if (bucket.id === 'no-cycle') return [2, '', 0];
      const cycle = catalog.get(bucket.id);
      return cycle ? [0, cycle.startDate, cycle.number] : [1, bucket.id, 0];
   };
   return [...buckets.values()].sort((a, b) => {
      const [groupA, dateA, numberA] = rank(a);
      const [groupB, dateB, numberB] = rank(b);
      return groupA - groupB || dateA.localeCompare(dateB) || numberA - numberB;
   });
}
