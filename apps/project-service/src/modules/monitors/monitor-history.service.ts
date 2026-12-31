import { EntityManager } from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import { HOUR_MS, uptimePercent, type UptimeWindow, windowStart } from './uptime';
import {
  ProjectMonitor,
  ProjectMonitorFailure,
  ProjectMonitorHour,
} from '../../data-access';
import { resolveProjectIntegrationAccess } from '../integrations/project-integration-access';
import { WorkspacesService } from '../workspaces/workspaces.service';

export const FAILURES_PER_PAGE = 10;

/** Tells what the uptime percentage of one server is made of. */
@Injectable()
export class MonitorHistoryService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async hours(projectId: string, id: string, window: UptimeWindow, actorId: string) {
    await this.requireMonitor(projectId, id, actorId);
    const since = windowStart(new Date(), window);
    const [hours, recorded] = await Promise.all([
      this.em.find(
        ProjectMonitorHour,
        { monitorId: id, hour: { $gte: since } },
        { orderBy: { hour: 'ASC' }, disableIdentityMap: true },
      ),
      this.countFailuresByHour(id, since),
    ]);
    const checks = hours.reduce((sum, hour) => sum + hour.checks, 0);
    const failures = hours.reduce((sum, hour) => sum + hour.failures, 0);
    return {
      checks,
      failures,
      uptime: uptimePercent(checks, failures),
      hours: hours.map((hour) => ({
        hour: hour.hour,
        checks: hour.checks,
        failures: hour.failures,
        // Failures counted before each one was kept with its reason.
        undetailed: Math.max(
          0,
          hour.failures - (recorded.get(hour.hour.getTime() / HOUR_MS) ?? 0),
        ),
      })),
    };
  }

  /** Failed checks, newest first. */
  async failures(
    projectId: string,
    id: string,
    { window, page = 1 }: { window: UptimeWindow; page?: number },
    actorId: string,
  ) {
    const { canManage } = await this.requireMonitor(projectId, id, actorId);
    const [found, total] = await this.em.findAndCount(
      ProjectMonitorFailure,
      { monitorId: id, checkedAt: { $gte: windowStart(new Date(), window) } },
      {
        orderBy: { checkedAt: 'DESC' },
        limit: FAILURES_PER_PAGE,
        offset: (page - 1) * FAILURES_PER_PAGE,
        disableIdentityMap: true,
      },
    );
    return {
      items: found.map(({ checkedAt, errorCode, durationMs, detail }) => ({
        checkedAt,
        errorCode,
        durationMs,
        // May repeat the address, which only those who could have entered it see.
        detail: canManage ? (detail ?? null) : null,
      })),
      total,
      pageSize: FAILURES_PER_PAGE,
    };
  }

  private async requireMonitor(projectId: string, id: string, actorId: string) {
    const { project, canManage } = await resolveProjectIntegrationAccess(
      this.em,
      this.workspacesService,
      projectId,
      actorId,
      false,
    );
    const count = await this.em.count(ProjectMonitor, { id, projectId: project.id });
    if (count === 0) throw new NotFoundException(`Monitor ${id} not found`);
    return { canManage };
  }

  /** Keys are whole hours since the epoch, so the time zone of the session is irrelevant. */
  private async countFailuresByHour(
    monitorId: string,
    since: Date,
  ): Promise<Map<number, number>> {
    const sql = this.em as SqlEntityManager;
    const meta = sql.getMetadata().get(ProjectMonitorFailure);
    const schema = meta.schema ?? sql.config.get('schema');
    const table = schema ? `"${schema}"."${meta.tableName}"` : `"${meta.tableName}"`;
    const rows = await sql.execute<{ hour: number; count: number }[]>(
      `select floor(extract(epoch from checked_at) / 3600)::int as hour, count(*)::int as count
       from ${table} where monitor_id = ? and checked_at >= ? group by 1`,
      [monitorId, since],
    );
    return new Map(rows.map(({ hour, count }) => [hour, count]));
  }
}
