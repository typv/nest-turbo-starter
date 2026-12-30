import { EntityManager } from '@mikro-orm/core';
import {
  DEFAULT_INTEGRATION_EVENT_FILTER,
  TARGET_EVENT_TYPES,
} from './integration-event-catalog';
import {
  IntegrationSubscription,
  Issue,
  IssueStatus,
  Member,
  Project,
  Team,
  TeamMember,
  Workspace,
  WorkspaceLarkIntegration,
  WorkspaceMember,
} from '../../data-access';

/**
 * Two workspaces (A, B), each with one team, one project and one issue in that project.
 * `member-owner` owns both. Workspace A also has an issue outside any project.
 */
export async function seedIntegrationFixtures(em: EntityManager): Promise<void> {
  em.persist(
    new Member({
      id: 'member-owner',
      email: 'owner@example.test',
      name: 'Owner Name',
      role: 'Member',
    }),
  );
  for (const key of ['a', 'b']) {
    em.persist([
      new Workspace({
        id: `workspace-${key}`,
        name: `Workspace ${key}`,
        slug: `ws-${key}`,
        ownerId: 'member-owner',
        inviteCode: `invite-${key}`,
      }),
      new WorkspaceMember({
        id: `workspace-member-${key}`,
        workspaceId: `workspace-${key}`,
        memberId: 'member-owner',
        role: 'Owner',
      }),
      new Team({
        id: `team-${key}`,
        name: `Team ${key}`,
        icon: 'circle',
        workspaceId: `workspace-${key}`,
      }),
      new TeamMember({ teamId: `team-${key}`, memberId: 'member-owner' }),
      new IssueStatus({
        id: `status-todo-${key}`,
        teamId: `team-${key}`,
        name: 'Todo',
        color: '#777777',
        category: 'unstarted',
      }),
      new IssueStatus({
        id: `status-done-${key}`,
        teamId: `team-${key}`,
        name: 'Done',
        color: '#777777',
        category: 'completed',
      }),
      new Project({
        id: `project-${key}`,
        name: `Project ${key.toUpperCase()}`,
        teamId: `team-${key}`,
        leadId: 'member-owner',
      }),
      new Issue({
        id: `issue-${key}`,
        identifier: `${key.toUpperCase()}-1`,
        title: `Issue in project ${key}`,
        creatorId: 'member-owner',
        teamId: `team-${key}`,
        projectId: `project-${key}`,
        statusId: `status-todo-${key}`,
        statusCategory: 'unstarted',
        priorityId: 'no-priority',
      }),
    ]);
  }
  em.persist(
    new Issue({
      id: 'issue-no-project',
      identifier: 'A-2',
      title: 'Issue outside projects',
      creatorId: 'member-owner',
      teamId: 'team-a',
      statusId: 'status-todo-a',
      statusCategory: 'unstarted',
      priorityId: 'no-priority',
    }),
  );
  await em.flush();
}

export function telegramSubscription(
  key: 'a' | 'b',
  overrides: Partial<IntegrationSubscription> = {},
): IntegrationSubscription {
  return new IntegrationSubscription({
    workspaceId: `workspace-${key}`,
    scopeType: 'project',
    scopeId: `project-${key}`,
    channel: 'telegram',
    destinationId: `-100${key === 'a' ? '1' : '2'}`,
    destinationName: `Group ${key}`,
    eventFilter: [...DEFAULT_INTEGRATION_EVENT_FILTER],
    createdBy: 'member-owner',
    ...overrides,
  });
}

export function larkSubscription(
  key: 'a' | 'b',
  overrides: Partial<IntegrationSubscription> = {},
): IntegrationSubscription {
  return telegramSubscription(key, {
    scopeType: 'workspace',
    scopeId: `workspace-${key}`,
    channel: 'lark',
    destinationId: `oc_${key}`,
    destinationName: `Lark group ${key}`,
    eventFilter: [...TARGET_EVENT_TYPES],
    ...overrides,
  });
}

export function larkIntegration(
  key: 'a' | 'b',
  overrides: Partial<WorkspaceLarkIntegration> = {},
): WorkspaceLarkIntegration {
  return new WorkspaceLarkIntegration({
    id: `lark-${key}`,
    workspaceId: `workspace-${key}`,
    appId: `cli_${key}`,
    appSecretCiphertext: `ciphertext-${key}`,
    domain: 'https://open.larksuite.com',
    groupChatId: `oc_assignments_${key}`,
    enabled: true,
    ...overrides,
  });
}
