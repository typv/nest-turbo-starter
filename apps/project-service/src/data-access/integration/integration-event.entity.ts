import { Entity, Index, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { v7 } from 'uuid';
import type { IntegrationScopeType } from './integration-subscription.entity';

/**
 * Snapshot of one activity, written in the same transaction as the activity itself.
 * Only written when at least one subscription wants it; channel adapters render `payload`.
 */
export interface IntegrationEventPayload {
  projectName: string;
  actorName: string;
  /** Human-readable change, e.g. "changed status to Done". */
  summary: string;
  issueIdentifier?: string;
  issueTitle?: string;
  /** Web path relative to the Circle web origin, e.g. "/acme/issue/ENG-1". */
  path: string;
}

/** Payload of `target.progress` and `target.reached`. Channels format the numbers. */
export interface TargetEntryEventPayload {
  workspaceName: string;
  label: string;
  unit: string;
  actorName: string;
  amount: number;
  reason: string;
  achieved: number;
  total: number;
  path: string;
}

/** Payload of `target.reminder`. Older versions listed several targets in one message. */
export interface TargetReminderEventPayload {
  targetId: string;
  workspaceName: string;
  targets: {
    label: string;
    unit: string;
    achieved: number;
    total: number;
    /** YYYY-MM-DD */
    dueDate: string | null;
    overdue: boolean;
  }[];
  /** Targets left out of the list. */
  moreCount: number;
  /** People to tag, for channels that can. */
  mentions: { name: string; openId: string }[];
  path: string;
}

/** Payload of `recurring.reminder`: one task that is not done in one period. */
export interface RecurringReminderEventPayload {
  taskId: string;
  /** "YYYY-MM-DD", "YYYY-MM" or "YYYY". */
  period: string;
  workspaceName: string;
  name: string;
  /** YYYY-MM-DD */
  dueDate: string;
  overdue: boolean;
  /** People to tag, for channels that can. */
  mentions: { name: string; openId: string }[];
  path: string;
}

/** Payload of `project.server_down` and `project.server_recovered`. Never holds the URL. */
export interface ServerEventPayload {
  projectName: string;
  monitorName: string;
  host: string;
  errorCode: string;
  /** ISO times of the outage; `endedAt` is null while the server is down. */
  startedAt: string;
  endedAt: string | null;
  timezone: string;
  /** People to tag; a missing account means that the channel can only name them. */
  mentions: { name: string; openId: string | null; telegramUsername: string | null }[];
  /** Everyone in the group, for channels that can. */
  mentionAll: boolean;
  path: string;
}

@Entity({ tableName: 'integration_events' })
@Index({ name: 'integration_events_created_at_index', properties: ['createdAt'] })
export class IntegrationEvent {
  @PrimaryKey({ type: 'uuid' })
  id: string = v7();

  @Property({ type: 'string' })
  workspaceId: string;

  @Property({ type: 'string' })
  scopeType: IntegrationScopeType = 'project';

  @Property({ type: 'string' })
  scopeId: string;

  @Property({ type: 'string' })
  eventType: string;

  @Property({ type: 'string' })
  actorId: string;

  /** Groups events of one bulk operation so adapters can send a single summary. */
  @Property({ type: 'uuid', nullable: true })
  correlationId?: string | null;

  @Property({ type: 'jsonb' })
  payload:
    | IntegrationEventPayload
    | TargetEntryEventPayload
    | TargetReminderEventPayload
    | RecurringReminderEventPayload
    | ServerEventPayload;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  constructor(partial?: Partial<IntegrationEvent>) {
    if (partial) Object.assign(this, partial);
  }
}
