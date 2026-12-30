import { EntityRepositoryType } from '@mikro-orm/core';
import { Entity, Index, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { TargetNotificationConfigRepository } from './target.repository';

/**
 * Which chat groups follow one target, and when they are reminded of it. A target without
 * one sends nothing. The id lists may hold groups and members that no longer exist; those
 * are ignored.
 */
@Entity({
  tableName: 'target_notification_configs',
  repository: () => TargetNotificationConfigRepository,
})
@Index({ properties: ['workspaceId'] })
export class TargetNotificationConfig {
  [EntityRepositoryType]?: TargetNotificationConfigRepository;

  @PrimaryKey({ type: 'string' })
  targetId: string;

  @Property({ type: 'string' })
  workspaceId: string;

  /** Ids of `IntegrationSubscription` that receive every message about the target. */
  @Property({ type: 'jsonb' })
  groupIds: string[];

  @Property({ type: 'boolean' })
  remindersEnabled: boolean;

  /** Sorted HH:mm times of day in the workspace's time zone. */
  @Property({ type: 'jsonb' })
  times: string[];

  /** Tagged in reminders. */
  @Property({ type: 'jsonb' })
  mentionMemberIds: string[];

  /** Latest handled "YYYY-MM-DD HH:mm" in the workspace's time zone; only later times are sent. */
  @Property({ type: 'string', length: 16 })
  lastSlot: string;

  @Property({ type: 'string' })
  updatedBy: string;

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<TargetNotificationConfig>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
