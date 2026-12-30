import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import type { MonitorAlertSettings } from './project-monitor.entity';

/** Alert settings for the servers of a project without their own. No row means nobody. */
@Entity({ tableName: 'project_monitor_alerts' })
export class ProjectMonitorAlerts implements MonitorAlertSettings {
  @PrimaryKey({ type: 'string' })
  projectId: string;

  @Property({ type: 'jsonb' })
  mentionMemberIds: string[];

  @Property({ type: 'boolean' })
  mentionAll: boolean;

  @Property({ type: 'string' })
  updatedBy: string;

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<ProjectMonitorAlerts>) {
    if (partial) Object.assign(this, partial);
  }
}
