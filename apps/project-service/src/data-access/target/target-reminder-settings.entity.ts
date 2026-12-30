import { EntityRepositoryType } from '@mikro-orm/core';
import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { TargetReminderSettingsRepository } from './target.repository';

/** The time zone in which a workspace's reminders and due dates are read. */
@Entity({
  tableName: 'target_reminder_settings',
  repository: () => TargetReminderSettingsRepository,
})
export class TargetReminderSettings {
  [EntityRepositoryType]?: TargetReminderSettingsRepository;

  @PrimaryKey({ type: 'string' })
  workspaceId: string;

  @Property({ type: 'string', length: 64 })
  timezone: string;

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
