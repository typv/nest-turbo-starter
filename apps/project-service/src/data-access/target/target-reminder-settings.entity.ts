import { EntityRepositoryType } from '@mikro-orm/core';
import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { TargetReminderSettingsRepository } from './target.repository';

/** When a workspace's Telegram groups are reminded of its running targets. */
@Entity({
  tableName: 'target_reminder_settings',
  repository: () => TargetReminderSettingsRepository,
})
export class TargetReminderSettings {
  [EntityRepositoryType]?: TargetReminderSettingsRepository;

  @PrimaryKey({ type: 'string' })
  workspaceId: string;

  @Property({ type: 'boolean' })
  enabled: boolean;

  @Property({ type: 'string', length: 64 })
  timezone: string;

  /** Sorted HH:mm times of day in `timezone`. */
  @Property({ type: 'jsonb' })
  times: string[];

  /** Latest handled "YYYY-MM-DD HH:mm" in `timezone`; only later times are sent. */
  @Property({ type: 'string', length: 16 })
  lastSlot: string;

  @Property({ type: 'string' })
  updatedBy: string;

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<TargetReminderSettings>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
