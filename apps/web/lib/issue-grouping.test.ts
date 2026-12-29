import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { englishTranslator } from '../i18n/testing';
import type { Issue } from '../mock-data/issues';
import { bucketIssues, bucketIssuesByCycle } from './issue-grouping';

const t = englishTranslator('catalog');

function makeIssue(id: string, overrides: Partial<Issue> = {}): Issue {
   return {
      id,
      identifier: id.toUpperCase(),
      title: `title ${id}`,
      description: '',
      status: { id: 'todo', name: 'Todo', color: '#999', category: 'unstarted', icon: () => null },
      assignee: null,
      priority: { id: 'no-priority', name: 'No priority', icon: () => null },
      labels: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      cycleId: '',
      rank: id,
      ...overrides,
   } as Issue;
}

const summary = (buckets: ReturnType<typeof bucketIssues>) =>
   buckets.map((b) => `${b.name}:${b.issues.map((i) => i.id).join(',')}/${b.total}`);

describe('bucketIssues', () => {
   const bug = { id: 'bug', name: 'Bug', color: '#f00' };
   const feature = { id: 'feature', name: 'Feature', color: '#0f0' };

   it('puts multi-label issues in each label group and unlabeled issues last', () => {
      const issues = [makeIssue('a', { labels: [feature, bug] }), makeIssue('b')];
      assert.deepEqual(summary(bucketIssues(issues, issues, 'label', t)), [
         'Bug:a/1',
         'Feature:a/1',
         'No label:b/1',
      ]);
   });

   it('keeps totals for groups emptied by filters', () => {
      const issues = [makeIssue('a', { labels: [bug] }), makeIssue('b')];
      assert.deepEqual(summary(bucketIssues(issues, [issues[1]], 'label', t)), [
         'Bug:/1',
         'No label:b/1',
      ]);
   });

   it('groups by status type in workflow order', () => {
      const started = makeIssue('s', {
         status: {
            id: 'ip',
            name: 'In Progress',
            color: '#ff0',
            category: 'started',
            icon: () => null,
         },
      });
      const backlog = makeIssue('b', {
         status: {
            id: 'bl',
            name: 'Backlog',
            color: '#999',
            category: 'backlog',
            icon: () => null,
         },
      });
      assert.deepEqual(
         summary(bucketIssues([started, backlog], [started, backlog], 'status-type', t)),
         ['Backlog:b/1', 'Started:s/1']
      );
   });

   it('groups sub-issues under their parent', () => {
      const parent = makeIssue('p');
      const child = makeIssue('c', { parentIssueId: 'p' });
      const orphan = makeIssue('o', { parentIssueId: 'missing' });
      assert.deepEqual(
         summary(bucketIssues([parent, child, orphan], [parent, child, orphan], 'parent', t)),
         ['P title p:c/1', 'Parent issue not in view:o/1', 'No parent issue:p/1']
      );
   });
});

describe('bucketIssuesByCycle', () => {
   const cycle = (id: string, number: number, startDate: string, name = '') => ({
      id,
      number,
      name,
      startDate,
   });

   it('orders cycles by start date, names unnamed cycles by number, and puts No cycle last', () => {
      const cycles = [cycle('c2', 2, '2026-12-08'), cycle('c1', 1, '2026-12-01', 'Kickoff')];
      const scope = [
         makeIssue('a', { cycleId: 'c2' }),
         makeIssue('b', { cycleId: 'c1' }),
         makeIssue('c'),
         makeIssue('d', { cycleId: 'c2' }),
      ];
      const visible = scope.filter((issue) => issue.id !== 'd');
      assert.deepEqual(
         bucketIssuesByCycle(scope, visible, cycles, t).map(
            (b) => `${b.name}:${b.issues.map((i) => i.id).join(',')}/${b.total}`
         ),
         ['Kickoff:b/1', 'Cycle 2:a/2', 'No cycle:c/1']
      );
   });

   it('keeps issues whose cycle is not in the catalog in a named fallback group', () => {
      const buckets = bucketIssuesByCycle([makeIssue('a', { cycleId: 'gone' })], [], [], t);
      assert.deepEqual(
         buckets.map((b) => [b.id, b.name, b.total]),
         [['gone', 'Unknown cycle', 1]]
      );
   });
});
