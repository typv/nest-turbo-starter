import { EntityManager, type FlushMode } from '@mikro-orm/core';
import type { IntegrationEventType, TargetEventType } from './integration-event-catalog';
import {
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationEventPayload,
  IntegrationSubscription,
  Member,
  Project,
  TargetEntryEventPayload,
  TargetReminderEventPayload,
  Team,
  Workspace,
  WorkspaceLarkIntegration,
} from '../../data-access';

/**
 * Lookups must not auto-flush: the caller's pending activity would otherwise be
 * committed on its own before the event, breaking the outbox guarantee.
 */
// Literal of `FlushMode.COMMIT`: unit tests mock `@mikro-orm/core`, so the enum value is
// not available at runtime there.
const NO_FLUSH = { flushMode: 'commit' as FlushMode } as const;

export interface PublishIntegrationEventInput {
  /** Project the activity belongs to; activities outside a project are not published. */
  projectId: string | null | undefined;
  eventType: IntegrationEventType;
  actorId: string;
  summary: string;
  issue?: { identifier: string; title: string };
  /** Bulk operation id from the web client, used to bundle messages. */
  correlationId?: string | null;
}

export interface ProjectAudience {
  project: Project;
  workspaceId: string;
  recipients: IntegrationSubscription[];
}

/** The groups linked to a project that want this event; null when there are none. */
export async function findProjectAudience(
  em: EntityManager,
  projectId: string,
  eventType: IntegrationEventType,
): Promise<ProjectAudience | null> {
  const subscriptions = await em.find(
    IntegrationSubscription,
    { scopeType: 'project', scopeId: projectId, status: 'active' },
    NO_FLUSH,
  );
  const wanted = subscriptions.filter((subscription) =>
    subscription.eventFilter.includes(eventType),
  );
  if (wanted.length === 0) return null;

  const project = await em.findOne(Project, { id: projectId }, NO_FLUSH);
  if (!project) return null;
  const team = await em.findOne(Team, { id: project.teamId }, NO_FLUSH);
  const workspaceId = team?.workspaceId;
  if (!workspaceId) return null;

  // Defense in depth: a subscription can only receive events of its own workspace.
  const recipients = await withoutDisabledLark(
    em,
    workspaceId,
    wanted.filter((subscription) => subscription.workspaceId === workspaceId),
  );
  return recipients.length > 0 ? { project, workspaceId, recipients } : null;
}

/** Lark groups only count while the Lark integration of the workspace is on. */
async function withoutDisabledLark(
  em: EntityManager,
  workspaceId: string,
  subscriptions: IntegrationSubscription[],
): Promise<IntegrationSubscription[]> {
  if (!subscriptions.some(({ channel }) => channel === 'lark')) return subscriptions;
  const lark = await em.findOne(
    WorkspaceLarkIntegration,
    { workspaceId, enabled: true },
    NO_FLUSH,
  );
  return lark ? subscriptions : subscriptions.filter(({ channel }) => channel !== 'lark');
}

/**
 * Persists one integration event plus a delivery per matching active subscription.
 * Only calls `persist`: the caller's flush/transaction commits it together with the
 * activity, so an activity and its notifications are never committed separately.
 * Returns the number of deliveries queued.
 */
export async function publishIntegrationEvent(
  em: EntityManager,
  input: PublishIntegrationEventInput,
): Promise<number> {
  if (!input.projectId) return 0;

  const audience = await findProjectAudience(em, input.projectId, input.eventType);
  if (!audience) return 0;
  const { project, workspaceId, recipients } = audience;

  const [workspace, actor] = await Promise.all([
    em.findOne(Workspace, { id: workspaceId }, NO_FLUSH),
    em.findOne(Member, { id: input.actorId }, NO_FLUSH),
  ]);
  const workspacePath = `/${workspace?.slug ?? workspaceId}`;
  const payload: IntegrationEventPayload = {
    projectName: project.name,
    actorName: actor?.name || 'Someone',
    summary: input.summary,
    path: input.issue
      ? `${workspacePath}/issue/${input.issue.identifier}`
      : `${workspacePath}/project/${project.id}/overview`,
    ...(input.issue
      ? { issueIdentifier: input.issue.identifier, issueTitle: input.issue.title }
      : {}),
  };

  return queueEvent(
    em,
    {
      workspaceId,
      scopeType: 'project',
      scopeId: project.id,
      eventType: input.eventType,
      actorId: input.actorId,
      correlationId: input.correlationId ?? null,
      payload,
    },
    recipients,
  );
}

export type PublishTargetEventInput = { workspaceId: string; actorId: string } & (
  | { eventType: 'target.progress' | 'target.reached'; payload: TargetEntryEventPayload }
  | { eventType: 'target.reminder'; payload: TargetReminderEventPayload }
);

/**
 * The groups among `groupIds` that can receive this event of the workspace's targets. Lark
 * groups only count while the Lark integration of the workspace is on.
 */
export async function findTargetRecipients(
  em: EntityManager,
  workspaceId: string,
  eventType: TargetEventType,
  groupIds: string[],
): Promise<IntegrationSubscription[]> {
  const groups = await findActiveGroups(em, workspaceId, groupIds);
  return groups.filter(({ eventFilter }) => eventFilter.includes(eventType));
}

/** The groups among `groupIds` that can receive messages of the workspace right now. */
export async function findActiveGroups(
  em: EntityManager,
  workspaceId: string,
  groupIds: string[],
): Promise<IntegrationSubscription[]> {
  if (groupIds.length === 0) return [];
  const subscriptions = await em.find(
    IntegrationSubscription,
    {
      id: { $in: groupIds },
      scopeType: 'workspace',
      scopeId: workspaceId,
      workspaceId,
      status: 'active',
    },
    NO_FLUSH,
  );
  return withoutDisabledLark(em, workspaceId, subscriptions);
}

/** Like `publishIntegrationEvent`, for a target and the groups that follow it. */
export function publishTargetEvent(
  em: EntityManager,
  input: PublishTargetEventInput,
  recipients: IntegrationSubscription[],
): number {
  if (recipients.length === 0) return 0;
  return queueEvent(
    em,
    { ...input, scopeType: 'workspace', scopeId: input.workspaceId },
    recipients,
  );
}

/** Persists the event with one delivery per group; the caller commits them. */
export function queueEvent(
  em: EntityManager,
  values: Partial<IntegrationEvent>,
  recipients: IntegrationSubscription[],
): number {
  const event = new IntegrationEvent(values);
  em.persist(event);
  for (const subscription of recipients) {
    em.persist(
      new IntegrationDelivery({
        eventId: event.id,
        subscriptionId: subscription.id,
        channel: subscription.channel,
        correlationId: event.correlationId,
      }),
    );
  }
  return recipients.length;
}
