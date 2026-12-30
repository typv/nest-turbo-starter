import { EntityManager } from '@mikro-orm/core';
import {
  Member,
  ProjectMonitor,
  ProjectMonitorAlerts,
  ProjectMonitorIncident,
  type ServerEventPayload,
  TargetReminderSettings,
  Workspace,
  WorkspaceLarkMember,
  WorkspaceMember,
  WorkspaceTelegramMember,
} from '../../data-access';
import type { ServerEventType } from '../integrations/integration-event-catalog';
import {
  findProjectAudience,
  queueEvent,
} from '../integrations/integration-event-publisher';
import { DEFAULT_TIMEZONE } from '../targets/local-clock';

/** Lark reads this account id as everyone in the group. */
export const LARK_EVERYONE = 'all';

/**
 * Tells the groups of the project that a server went down or came back. Runs in the
 * transaction that records it, so neither is ever saved without the other.
 */
export async function publishServerEvent(
  tx: EntityManager,
  eventType: ServerEventType,
  monitor: ProjectMonitor,
  incident: ProjectMonitorIncident,
): Promise<number> {
  const audience = await findProjectAudience(tx, monitor.projectId, eventType);
  if (!audience) return 0;
  const { project, workspaceId, recipients } = audience;
  const [workspace, settings, people] = await Promise.all([
    tx.findOne(Workspace, { id: workspaceId }),
    tx.findOne(TargetReminderSettings, { workspaceId }),
    // Good news does not need anyone's attention.
    eventType === 'project.server_down'
      ? peopleToTag(tx, monitor, workspaceId)
      : { mentions: [], mentionAll: false },
  ]);
  const payload: ServerEventPayload = {
    projectName: project.name,
    monitorName: monitor.name,
    host: new URL(monitor.url).host,
    errorCode: incident.errorCode,
    startedAt: incident.startedAt.toISOString(),
    endedAt: incident.endedAt?.toISOString() ?? null,
    timezone: settings?.timezone ?? DEFAULT_TIMEZONE,
    ...people,
    path: `/${workspace?.slug ?? workspaceId}/project/${project.id}/uptime`,
  };
  return queueEvent(
    tx,
    {
      workspaceId,
      scopeType: 'project',
      scopeId: project.id,
      eventType,
      actorId: 'system',
      correlationId: null,
      payload,
    },
    recipients,
  );
}

/** The chosen people who are still in the workspace, with the accounts they have. */
async function peopleToTag(
  tx: EntityManager,
  monitor: ProjectMonitor,
  workspaceId: string,
): Promise<Pick<ServerEventPayload, 'mentions' | 'mentionAll'>> {
  const alerts =
    monitor.alerts ??
    (await tx.findOne(ProjectMonitorAlerts, { projectId: monitor.projectId }));
  if (!alerts) return { mentions: [], mentionAll: false };
  const people = await findPeople(tx, workspaceId, alerts.mentionMemberIds);
  return {
    mentions: people.map(({ id: _id, ...person }) => person),
    mentionAll: alerts.mentionAll,
  };
}

/** Members of the workspace with their chat accounts; all of them without `memberIds`. */
export async function findPeople(
  em: EntityManager,
  workspaceId: string,
  memberIds?: string[],
) {
  const scope = { workspaceId, ...(memberIds && { memberId: { $in: memberIds } }) };
  const [memberships, larkAccounts, telegramAccounts] = await Promise.all([
    em.find(WorkspaceMember, scope),
    em.find(WorkspaceLarkMember, scope),
    em.find(WorkspaceTelegramMember, scope),
  ]);
  const members = await em.find(
    Member,
    { id: { $in: memberships.map((membership) => membership.memberId) } },
    { orderBy: { name: 'ASC', id: 'ASC' } },
  );
  const openIds = new Map(
    larkAccounts
      .filter(({ openId }) => openId !== LARK_EVERYONE)
      .map(({ memberId, openId }) => [memberId, openId]),
  );
  const usernames = new Map(
    telegramAccounts.map(({ memberId, username }) => [memberId, username]),
  );
  return members.map(({ id, name, email }) => ({
    id,
    name: name || email,
    openId: openIds.get(id) ?? null,
    telegramUsername: usernames.get(id) ?? null,
  }));
}
