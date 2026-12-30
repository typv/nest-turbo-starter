import { EntityManager } from '@mikro-orm/core';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { UpdateMonitorAlertsDto } from './dto/monitor-alerts.dto';
import { findPeople } from './monitor-events';
import {
  type MonitorAlertSettings,
  ProjectMonitor,
  ProjectMonitorAlerts,
} from '../../data-access';
import { findProjectAudience } from '../integrations/integration-event-publisher';
import {
  type ProjectIntegrationAccess,
  resolveProjectIntegrationAccess,
} from '../integrations/project-integration-access';
import { WorkspacesService } from '../workspaces/workspaces.service';

/** Whom the bots tag when a server of a project goes down. */
@Injectable()
export class MonitorAlertsService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async get(projectId: string, actorId: string) {
    const access = await this.access(projectId, actorId);
    return this.describe(access, await this.findProjectAlerts(access.project.id));
  }

  /** What applies to one server: its own settings, or those of the project. */
  async getForMonitor(projectId: string, monitorId: string, actorId: string) {
    const access = await this.access(projectId, actorId);
    const monitor = await this.em.findOne(
      ProjectMonitor,
      { id: monitorId, projectId: access.project.id },
      { disableIdentityMap: true },
    );
    if (!monitor) throw new NotFoundException(`Monitor ${monitorId} not found`);
    const alerts = monitor.alerts ?? (await this.findProjectAlerts(access.project.id));
    return {
      ...(await this.describe(access, alerts)),
      isOwn: Boolean(monitor.alerts),
    };
  }

  private async describe(
    { project, workspaceId, canManage }: ProjectIntegrationAccess,
    alerts: MonitorAlertSettings | null,
  ) {
    const audience = await findProjectAudience(
      this.em,
      project.id,
      'project.server_down',
    );
    const chosenIds = alerts?.mentionMemberIds ?? [];
    // Only those who can choose need everyone; the others see who has been chosen.
    const people = await findPeople(
      this.em,
      workspaceId,
      canManage ? undefined : chosenIds,
    );
    const known = new Set(people.map((person) => person.id));
    const channels = (audience?.recipients ?? []).map(({ channel }) => channel);
    return {
      canManage,
      mentionMemberIds: chosenIds.filter((id) => known.has(id)),
      mentionAll: alerts?.mentionAll ?? false,
      people: people.map(({ id, name, openId, telegramUsername }) => ({
        id,
        name,
        hasLark: openId !== null,
        hasTelegram: telegramUsername !== null,
      })),
      /** Groups that are told when a server goes down. */
      groups: {
        lark: channels.filter((channel) => channel === 'lark').length,
        telegram: channels.filter((channel) => channel === 'telegram').length,
      },
    };
  }

  async update(projectId: string, dto: UpdateMonitorAlertsDto, actorId: string) {
    const { project, workspaceId } = await this.access(projectId, actorId, true);
    await this.requireMembers(workspaceId, dto.mentionMemberIds);
    await this.em.upsert(ProjectMonitorAlerts, {
      projectId: project.id,
      mentionMemberIds: dto.mentionMemberIds,
      mentionAll: dto.mentionAll,
      updatedBy: actorId,
      updatedAt: new Date(),
    });
    return this.get(projectId, actorId);
  }

  /** Without settings the server follows the project again. */
  async updateForMonitor(
    projectId: string,
    monitorId: string,
    dto: UpdateMonitorAlertsDto | null,
    actorId: string,
  ) {
    const { project, workspaceId } = await this.access(projectId, actorId, true);
    if (dto) await this.requireMembers(workspaceId, dto.mentionMemberIds);
    const alerts = dto && {
      mentionMemberIds: dto.mentionMemberIds,
      mentionAll: dto.mentionAll,
    };
    const changed = await this.em.nativeUpdate(
      ProjectMonitor,
      { id: monitorId, projectId: project.id },
      { alerts },
    );
    if (changed === 0) throw new NotFoundException(`Monitor ${monitorId} not found`);
    return this.getForMonitor(projectId, monitorId, actorId);
  }

  private findProjectAlerts(projectId: string) {
    return this.em.findOne(ProjectMonitorAlerts, { projectId });
  }

  private async requireMembers(workspaceId: string, memberIds: string[]) {
    const people = await findPeople(this.em, workspaceId, memberIds);
    if (people.length !== memberIds.length) {
      throw new BadRequestException('Choose members of this workspace');
    }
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
}
