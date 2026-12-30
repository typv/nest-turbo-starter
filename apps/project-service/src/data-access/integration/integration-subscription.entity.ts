import {
  Entity,
  Index,
  PrimaryKey,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { v7 } from 'uuid';

/** Chat channels that can receive integration events. Add a value per new adapter. */
export type IntegrationChannel = 'telegram' | 'lark';

/** What a subscription is attached to: a project's activity or a workspace's targets. */
export type IntegrationScopeType = 'project' | 'workspace';

export type IntegrationSubscriptionStatus = 'active' | 'needs_config' | 'disabled';

/**
 * One external destination (e.g. a Telegram group) that receives a scope's events.
 * Channel-agnostic: `destinationId` is the channel's address (chat id).
 */
@Entity({ tableName: 'integration_subscriptions' })
@Unique({
  name: 'integration_subscriptions_destination_unique',
  properties: ['channel', 'scopeType', 'scopeId', 'destinationId'],
})
@Index({
  name: 'integration_subscriptions_scope_status_index',
  properties: ['scopeType', 'scopeId', 'status'],
})
export class IntegrationSubscription {
  @PrimaryKey({ type: 'uuid' })
  id: string = v7();

  @Property({ type: 'string' })
  workspaceId: string;

  @Property({ type: 'string' })
  scopeType: IntegrationScopeType = 'project';

  @Property({ type: 'string' })
  scopeId: string;

  @Property({ type: 'string' })
  channel: IntegrationChannel;

  @Property({ type: 'string' })
  destinationId: string;

  @Property({ type: 'text', nullable: true })
  destinationName?: string | null;

  @Property({ type: 'jsonb' })
  eventFilter: string[] = [];

  @Property({ type: 'string', default: 'active' })
  status: IntegrationSubscriptionStatus = 'active';

  @Property({ type: 'string', nullable: true })
  lastErrorCode?: string | null;

  @Property({ type: 'string' })
  createdBy: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<IntegrationSubscription>) {
    if (partial) Object.assign(this, partial);
  }
}
