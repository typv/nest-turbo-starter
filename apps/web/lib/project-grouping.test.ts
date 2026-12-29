import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { englishTranslator } from '../i18n/testing';
import type { Project } from '../mock-data/projects';
import { groupProjects } from './project-grouping';

const t = englishTranslator('catalog');

const user = (id: string, name: string) => ({ id, name }) as NonNullable<Project['lead']>;

function makeProject(id: string, overrides: Partial<Project> = {}): Project {
   return {
      id,
      name: id,
      status: { id: 'planned', name: 'Planned', color: '#999', category: 'unstarted' },
      icon: (() => null) as unknown as Project['icon'],
      percentComplete: 0,
      priority: { id: 'no-priority', name: 'No priority', icon: () => null },
      health: { id: 'no-update', color: '#999' },
      teamId: 'team-a',
      labels: [],
      ...overrides,
   };
}

const names = (groups: { name: string; projects: Project[] }[]) =>
   groups.map((group) => `${group.name}:${group.projects.map((p) => p.id).join(',')}`);

describe('groupProjects', () => {
   it('returns one group without grouping', () => {
      const projects = [makeProject('a'), makeProject('b')];
      assert.deepEqual(names(groupProjects(projects, 'none', t)), ['All projects:a,b']);
   });

   it('groups by priority in catalog order and hides empty groups by default', () => {
      const projects = [
         makeProject('low', { priority: { id: 'low', name: 'Low', icon: () => null } }),
         makeProject('urgent', { priority: { id: 'urgent', name: 'Urgent', icon: () => null } }),
      ];
      assert.deepEqual(names(groupProjects(projects, 'priority', t)), ['Urgent:urgent', 'Low:low']);
      assert.equal(groupProjects(projects, 'priority', t, { showEmpty: true }).length, 5);
   });

   it('groups by status ordered by category then position', () => {
      const started = {
         id: 's2',
         name: 'In Progress',
         color: '#f00',
         category: 'started' as const,
      };
      const backlog = { id: 's1', name: 'Backlog', color: '#0f0', category: 'backlog' as const };
      const projects = [
         makeProject('a', { status: started }),
         makeProject('b', { status: backlog }),
      ];
      assert.deepEqual(names(groupProjects(projects, 'status', t)), ['Backlog:b', 'In Progress:a']);
      assert.deepEqual(names(groupProjects(projects, 'status-type', t)), [
         'Backlog:b',
         'In progress:a',
      ]);
   });

   it('places multi-valued projects in every member and label group, with a trailing none group', () => {
      const ann = user('u1', 'Ann');
      const bob = user('u2', 'Bob');
      const projects = [
         makeProject('a', { members: [bob, ann] }),
         makeProject('b', { members: [ann] }),
         makeProject('c'),
      ];
      assert.deepEqual(names(groupProjects(projects, 'member', t)), [
         'Ann:a,b',
         'Bob:a',
         'No members:c',
      ]);
      const label = { id: 'l1', name: 'Product', color: '#00f' };
      assert.deepEqual(
         names(
            groupProjects([makeProject('x', { labels: [label] }), makeProject('y')], 'label', t)
         ),
         ['Product:x', 'No label:y']
      );
   });

   it('groups by lead and health', () => {
      const projects = [
         makeProject('a', { lead: user('u1', 'Ann') }),
         makeProject('b', {
            health: { id: 'at-risk', color: '#ff0' },
         }),
      ];
      assert.deepEqual(names(groupProjects(projects, 'lead', t)), ['Ann:a', 'No lead:b']);
      assert.deepEqual(names(groupProjects(projects, 'health', t)), ['At risk:b', 'No update:a']);
   });

   it('groups by team, including shared teams only inside a team-scoped page', () => {
      const teams = [
         { id: 'team-a', name: 'A' },
         { id: 'team-b', name: 'B' },
      ];
      const shared = makeProject('s', { teamId: 'team-a', teamIds: ['team-a', 'team-b'] });
      assert.deepEqual(names(groupProjects([shared], 'team', t, { teams })), ['A:s']);
      assert.deepEqual(names(groupProjects([shared], 'team', t, { teams, teamId: 'team-b' })), [
         'B:s',
      ]);
   });
});
