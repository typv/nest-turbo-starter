import { Entity, Index, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { v7 } from 'uuid';

/** `pending` until the first success or the failure that makes it `down`. */
export type MonitorStatus = 'pending' | 'up' | 'down';

/** Whom to tag when a server goes down. */
export interface MonitorAlertSettings {
  /** May hold people who have left the workspace; those are ignored. */
  mentionMemberIds: string[];
  /** Everyone in the group. Lark only: Telegram has no such tag for bots. */
  mentionAll: boolean;
}

/** A server address of a project, called every minute to tell whether it is up. */
@Entity({ tableName: 'project_monitors' })
@Index({ name: 'project_monitors_project_id_index', properties: ['projectId'] })
export class ProjectMonitor {
  @PrimaryKey({ type: 'uuid' })
  id: string = v7();

  @Property({ type: 'string' })
  projectId: string;

  @Property({ type: 'string', length: 80 })
  name: string;

  /** May contain a token: only shown to people who manage the project, never logged. */
  @Property({ type: 'text' })
  url: string;

  @Property({ type: 'boolean', default: true })
  enabled = true;

  @Property({ type: 'string', length: 16, default: 'pending' })
  status: MonitorStatus = 'pending';

  @Property({ type: 'integer', default: 0 })
  failureStreak = 0;

  /** First failure of the current streak. */
  @Property({ type: 'timestamp with time zone', nullable: true })
  failingSince?: Date | null;

  /** When the round of the latest counted check started, not when the server answered. */
  @Property({ type: 'timestamp with time zone', nullable: true })
  lastCheckedAt?: Date | null;

  @Property({ type: 'string', length: 40, nullable: true })
  lastErrorCode?: string | null;

  /** Replaces the alert settings of the project for this server; null follows them. */
  @Property({ type: 'jsonb', nullable: true })
  alerts?: MonitorAlertSettings | null;

  @Property({ type: 'string' })
  createdBy: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<ProjectMonitor>) {
    if (partial) Object.assign(this, partial);
  }
}

/** Checks of one monitor in one hour; uptime percentages are sums of these. */
@Entity({ tableName: 'project_monitor_hours' })
export class ProjectMonitorHour {
  @PrimaryKey({ type: 'uuid' })
  monitorId: string;

  /** Start of the hour. */
  @PrimaryKey({ type: 'timestamp with time zone' })
  hour: Date;

  @Property({ type: 'integer' })
  checks = 0;

  @Property({ type: 'integer' })
  failures = 0;

  constructor(partial?: Partial<ProjectMonitorHour>) {
    if (partial) Object.assign(this, partial);
  }
}

/** One failed check. Successful ones are only counted, in `ProjectMonitorHour`. */
@Entity({ tableName: 'project_monitor_failures' })
export class ProjectMonitorFailure {
  @PrimaryKey({ type: 'uuid' })
  monitorId: string;

  /** When the round of the check started, like `lastCheckedAt`. */
  @PrimaryKey({ type: 'timestamp with time zone' })
  checkedAt: Date;

  @Property({ type: 'string', length: 40 })
  errorCode: string;

  /** From the call until the server answered or the call failed. */
  @Property({ type: 'integer' })
  durationMs: number;

  /**
   * Start of the answer, or the error of the system. It may repeat the address with its
   * token: only shown to people who manage the project, never logged.
   */
  @Property({ type: 'text', nullable: true })
  detail?: string | null;

  constructor(partial?: Partial<ProjectMonitorFailure>) {
    if (partial) Object.assign(this, partial);
  }
}

/** One period during which a server was down; open while `endedAt` is null. */
@Entity({ tableName: 'project_monitor_incidents' })
@Index({
  name: 'project_monitor_incidents_monitor_id_started_at_index',
  properties: ['monitorId', 'startedAt'],
})
export class ProjectMonitorIncident {
  @PrimaryKey({ type: 'uuid' })
  id: string = v7();

  @Property({ type: 'uuid' })
  monitorId: string;

  @Property({ type: 'timestamp with time zone' })
  startedAt: Date;

  @Property({ type: 'timestamp with time zone', nullable: true })
  endedAt?: Date | null;

  @Property({ type: 'string', length: 40 })
  errorCode: string;

  constructor(partial?: Partial<ProjectMonitorIncident>) {
    if (partial) Object.assign(this, partial);
  }
}
