import { EntityRepositoryType, PrimaryKeyProp } from '@mikro-orm/core';
import { Entity, Index, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import {
  RecurringTaskCompletionRepository,
  RecurringTaskRepository,
} from './recurring-task.repository';

export type RecurringFrequency = 'daily' | 'monthly' | 'yearly';

/**
 * Work that comes back every day, month or year, and whom to remind of it. The id lists may
 * hold groups and members that no longer exist; those are ignored.
 */
@Entity({ tableName: 'recurring_tasks', repository: () => RecurringTaskRepository })
@Index({ properties: ['workspaceId'] })
export class RecurringTask {
  [EntityRepositoryType]?: RecurringTaskRepository;

  @PrimaryKey({ type: 'string' })
  id: string;

  @Property({ type: 'string' })
  workspaceId: string;

  @Property({ type: 'string', length: 120 })
  name: string;

  @Property({ type: 'text', nullable: true })
  note?: string | null;

  /** Never changes: the periods of the completions are written in its format. */
  @Property({ type: 'string', length: 10 })
  frequency: RecurringFrequency;

  /** 1-12; yearly tasks only. */
  @Property({ type: 'smallint', nullable: true })
  dueMonth?: number | null;

  /** 1-31; monthly and yearly tasks only. A shorter month uses its last day. */
  @Property({ type: 'smallint', nullable: true })
  dueDay?: number | null;

  /** "YYYY-MM-DD", "YYYY-MM" or "YYYY"; earlier periods do not count. */
  @Property({ type: 'string', length: 10 })
  firstPeriod: string;

  /** Ids of `IntegrationSubscription` that are reminded. */
  @Property({ type: 'jsonb' })
  groupIds: string[] = [];

  @Property({ type: 'boolean' })
  remindersEnabled = false;

  /** Sorted HH:mm times of day in the workspace's time zone. */
  @Property({ type: 'jsonb' })
  times: string[] = [];

  /** Tagged in Lark groups. */
  @Property({ type: 'jsonb' })
  mentionMemberIds: string[] = [];

  /** Latest handled "YYYY-MM-DD HH:mm" in the workspace's time zone; only later times are sent. */
  @Property({ type: 'string', length: 16 })
  lastSlot: string;

  @Property({ type: 'string' })
  creatorId: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<RecurringTask>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}

/** A period in which the work was done. Without a row it was not. */
@Entity({
  tableName: 'recurring_task_completions',
  repository: () => RecurringTaskCompletionRepository,
})
export class RecurringTaskCompletion {
  [EntityRepositoryType]?: RecurringTaskCompletionRepository;
  [PrimaryKeyProp]?: ['taskId', 'period'];

  @PrimaryKey({ type: 'string' })
  taskId: string;

  @PrimaryKey({ type: 'string', length: 10 })
  period: string;

  @Property({ type: 'string' })
  completedBy: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  completedAt: Date = new Date();

  constructor(partial?: Partial<RecurringTaskCompletion>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
