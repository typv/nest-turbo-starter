import { EntityManager, LockMode } from '@mikro-orm/core';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateMonitorDto, UpdateMonitorDto } from './dto/monitor.dto';
import { closeIncident } from './monitor-checks.service';
import { leadsToPrivateAddress } from './monitor-probe';
import { summarizeUptime, uptimeSince } from './uptime';
import {
  Project,
  ProjectMonitor,
  ProjectMonitorFailure,
  ProjectMonitorHour,
  ProjectMonitorIncident,
  Team,
  TeamMember,
  WorkspaceMember,
} from '../../data-access';
import {
  canManageProject,
  resolveProjectIntegrationAccess,
} from '../integrations/project-integration-access';
import { resolveWorkspaceRole } from '../workspaces/workspace-role-scope';
import { WorkspacesService } from '../workspaces/workspaces.service';

export const MAX_MONITORS_PER_PROJECT = 10;
const LISTED_INCIDENTS = 5;

/** Server addresses of a project with their uptime (HTTP API behind the project pages). */
@Injectable()
export class MonitorsService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async list(projectId: string, actorId: string) {
    const { project, canManage } = await this.access(projectId, actorId);
    const monitors = await this.em.find(
      ProjectMonitor,
      { projectId: project.id },
      { orderBy: { createdAt: 'ASC', id: 'ASC' } },
    );
    return { canManage, items: await this.describe(monitors, canManage) };
  }

  /** Every project of a workspace with its servers, also projects that have none yet. */
  async listWorkspace(workspaceRef: string, actorId: string) {
    const { workspace } = await resolveWorkspaceRole(this.em, this.workspacesService, {
      memberId: actorId,
      workspaceRef,
      notFoundMessage: `Workspace ${workspaceRef} not found`,
      guestMessage: 'Guests cannot see the servers of a workspace',
    });
    const teams = await this.em.find(Team, { workspaceId: workspace.id });
    const teamIds = teams.map((team) => team.id);
    const [projects, membership, teamMemberships] = await Promise.all([
      this.em.find(
        Project,
        { teamId: { $in: teamIds } },
        { orderBy: { name: 'ASC', id: 'ASC' } },
      ),
      this.em.findOne(WorkspaceMember, { workspaceId: workspace.id, memberId: actorId }),
      this.em.find(TeamMember, { teamId: { $in: teamIds }, memberId: actorId }),
    ]);
    const monitors = await this.em.find(
      ProjectMonitor,
      { projectId: { $in: projects.map((project) => project.id) } },
      { orderBy: { createdAt: 'ASC', id: 'ASC' } },
    );
    const now = new Date();
    const hours = await this.findHours(monitors, now);
    return Promise.all(
      projects.map(async (project) => {
        const canManage = canManageProject(actorId, {
          project,
          workspaceOwnerId: workspace.ownerId,
          workspaceRole: membership?.role,
          teamRole: teamMemberships.find((member) => member.teamId === project.teamId)
            ?.role,
        });
        const own = monitors.filter((monitor) => monitor.projectId === project.id);
        const items = await this.describe(own, canManage, now, hours);
        return { id: project.id, name: project.name, canManage, items };
      }),
    );
  }

  async create(projectId: string, dto: CreateMonitorDto, actorId: string) {
    const { project } = await this.access(projectId, actorId, true);
    const url = await parsePublicUrl(dto.url);
    const monitor = await this.em.transactional(async (tx) => {
      // Locking the project keeps two requests from both taking the last place.
      await tx.findOne(
        Project,
        { id: project.id },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      const count = await tx.count(ProjectMonitor, { projectId: project.id });
      if (count >= MAX_MONITORS_PER_PROJECT) {
        throw new BadRequestException(
          `A project can monitor at most ${MAX_MONITORS_PER_PROJECT} servers`,
        );
      }
      const created = new ProjectMonitor({
        projectId: project.id,
        name: dto.name,
        url,
        createdBy: actorId,
      });
      tx.persist(created);
      return created;
    });
    return this.describeOne(monitor);
  }

  async update(projectId: string, id: string, dto: UpdateMonitorDto, actorId: string) {
    await this.access(projectId, actorId, true);
    if (dto.name === undefined && dto.url === undefined && dto.enabled === undefined) {
      throw new BadRequestException('Nothing to update');
    }
    const url = dto.url === undefined ? undefined : await parsePublicUrl(dto.url);
    const monitor = await this.change(projectId, id, async (tx, found) => {
      if (dto.name !== undefined) found.name = dto.name;
      const changesUrl = url !== undefined && url !== found.url;
      const changesEnabled = dto.enabled !== undefined && dto.enabled !== found.enabled;
      if (!changesUrl && !changesEnabled) return;
      // What is known about the server no longer applies. An open outage ends here
      // without counting as a recovery: nobody has seen the server answer.
      await closeIncident(tx, found.id, new Date());
      tx.assign(found, {
        url: url ?? found.url,
        enabled: dto.enabled ?? found.enabled,
        status: 'pending',
        failureStreak: 0,
        failingSince: null,
        lastCheckedAt: null,
        lastErrorCode: null,
      });
    });
    return this.describeOne(monitor);
  }

  async remove(projectId: string, id: string, actorId: string) {
    await this.access(projectId, actorId, true);
    await this.change(projectId, id, async (tx, monitor) => {
      await tx.nativeDelete(ProjectMonitorHour, { monitorId: id });
      await tx.nativeDelete(ProjectMonitorFailure, { monitorId: id });
      await tx.nativeDelete(ProjectMonitorIncident, { monitorId: id });
      tx.remove(monitor);
    });
    return { success: true };
  }

  private access(projectId: string, actorId: string, requireManage = false) {
    return resolveProjectIntegrationAccess(
      this.em,
      this.workspacesService,
      projectId,
      actorId,
      requireManage,
    );
  }

  /** Locks the monitor, so a check in progress cannot bring old state back. */
  private change(
    projectId: string,
    id: string,
    apply: (tx: EntityManager, monitor: ProjectMonitor) => Promise<void>,
  ): Promise<ProjectMonitor> {
    return this.em.transactional(async (tx) => {
      const monitor = await tx.findOne(
        ProjectMonitor,
        { id, projectId },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (!monitor) throw new NotFoundException(`Monitor ${id} not found`);
      await apply(tx, monitor);
      return monitor;
    });
  }

  private async describeOne(monitor: ProjectMonitor) {
    const [item] = await this.describe([monitor], true);
    return item;
  }

  /** Counts of the longest window, by monitor. */
  private async findHours(monitors: ProjectMonitor[], now: Date) {
    const hours = await this.em.find(
      ProjectMonitorHour,
      {
        monitorId: { $in: monitors.map((monitor) => monitor.id) },
        hour: { $gte: uptimeSince(now) },
      },
      { disableIdentityMap: true },
    );
    return Map.groupBy(hours, (hour) => hour.monitorId);
  }

  private async describe(
    monitors: ProjectMonitor[],
    canManage: boolean,
    now = new Date(),
    knownHours?: Map<string, ProjectMonitorHour[]>,
  ) {
    const hours = knownHours ?? (await this.findHours(monitors, now));
    return Promise.all(
      monitors.map(async (monitor) => {
        const incidents = await this.em.find(
          ProjectMonitorIncident,
          { monitorId: monitor.id },
          { orderBy: { startedAt: 'DESC' }, limit: LISTED_INCIDENTS },
        );
        return {
          id: monitor.id,
          name: monitor.name,
          host: new URL(monitor.url).host,
          // May contain a token, so only those who could have entered it see it.
          url: canManage ? monitor.url : null,
          enabled: monitor.enabled,
          status: monitor.status,
          lastCheckedAt: monitor.lastCheckedAt ?? null,
          lastErrorCode: monitor.lastErrorCode ?? null,
          hasOwnAlerts: Boolean(monitor.alerts),
          uptime: summarizeUptime(hours.get(monitor.id) ?? [], now),
          incidents: incidents.map(({ id, startedAt, endedAt, errorCode }) => ({
            id,
            startedAt,
            endedAt: endedAt ?? null,
            errorCode,
          })),
        };
      }),
    );
  }
}

async function parsePublicUrl(value: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new BadRequestException('url must be a valid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BadRequestException('url must start with http:// or https://');
  }
  if (url.username || url.password) {
    throw new BadRequestException('url must not contain a username or password');
  }
  url.hash = '';
  if (await leadsToPrivateAddress(url.href)) {
    throw new BadRequestException({
      message: 'Only servers with a public address can be monitored',
      errorCode: 'blocked_address',
    });
  }
  return url.href;
}
