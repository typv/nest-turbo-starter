import { EntityRepositoryType } from '@mikro-orm/core';
import { Entity, Index, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { TargetEntryRepository, TargetRepository } from './target.repository';

/** A number the workspace works towards. Progress is the sum of its entries. */
@Entity({ tableName: 'targets', repository: () => TargetRepository })
@Index({ properties: ['workspaceId'] })
export class Target {
  [EntityRepositoryType]?: TargetRepository;

  @PrimaryKey({ type: 'string' })
  id: string;

  @Property({ type: 'string' })
  workspaceId: string;

  @Property({ type: 'string', length: 80 })
  label: string;

  @Property({ type: 'string', length: 24 })
  unit: string;

  /** PostgreSQL returns numeric columns as text. */
  @Property({ type: 'decimal', precision: 18, scale: 0 })
  targetValue: string;

  /** YYYY-MM-DD, so the day never shifts with a time zone. */
  @Property({ type: 'string', length: 10, nullable: true })
  dueDate?: string | null;

  @Property({ type: 'timestamp with time zone', nullable: true })
  archivedAt?: Date | null;

  @Property({ type: 'string' })
  creatorId: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<Target>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}

/** One achievement counted towards a target. */
@Entity({ tableName: 'target_entries', repository: () => TargetEntryRepository })
@Index({ properties: ['targetId', 'occurredAt'] })
export class TargetEntry {
  [EntityRepositoryType]?: TargetEntryRepository;

  /** Chosen by the client, so sending the same entry again does not count twice. */
  @PrimaryKey({ type: 'string' })
  id: string;

  @Property({ type: 'string' })
  targetId: string;

  @Property({ type: 'decimal', precision: 18, scale: 0 })
  amount: string;

  @Property({ type: 'string', length: 280 })
  reason: string;

  @Property({ type: 'timestamp with time zone' })
  occurredAt: Date;

  @Property({ type: 'string' })
  actorId: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  constructor(partial?: Partial<TargetEntry>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
