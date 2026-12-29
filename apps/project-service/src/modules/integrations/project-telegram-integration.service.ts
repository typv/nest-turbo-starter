import { EntityManager } from '@mikro-orm/core';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UpdateProjectTelegramSubscriptionDto } from './dto/update-project-telegram-subscription.dto';
import {
  DEFAULT_INTEGRATION_EVENT_FILTER,
  INTEGRATION_EVENT_TYPES,
} from './integration-event-catalog';
import { IntegrationLinkCodeService } from './integration-link-code.service';
import {
  createTelegramLinkCode,
  listTelegramSubscriptions,
  removeTelegramSubscription,
  type TelegramScope,
  updateTelegramSubscription,
} from './telegram-subscriptions';
import {
  Project,
  ProjectTeam,
  Team,
  TeamMember,
  Workspace,
  WorkspaceMember,
} from '../../data-access';
import { canManageTeamRole } from '../access-control';
import { WorkspacesService } from '../workspaces/workspaces.service';

interface ProjectIntegrationAccess {
  project: Project;
  workspaceId: string;
  canManage: boolean;
}

function scopeOf({ project, workspaceId }: ProjectIntegrationAccess): TelegramScope {
  return { workspaceId, scopeType: 'project', scopeId: project.id };
}

/** Project-scoped management of Telegram groups (HTTP API behind project settings). */
@Injectable()
export class ProjectTelegramIntegrationService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
    private readonly linkCodes: IntegrationLinkCodeService,
    private readonly configService: ConfigService,
  ) {}

  async list(projectId: string, actorId: string) {
    const access = await this.resolveAccess(projectId, actorId);
    const subscriptions = await listTelegramSubscriptions(this.em, scopeOf(access));
    return {
      canManage: access.canManage,
      botUsername: this.botUsername(),
      eventTypes: INTEGRATION_EVENT_TYPES,
      defaultEventFilter: DEFAULT_INTEGRATION_EVENT_FILTER,
      subscriptions,
    };
  }

  async createLinkCode(projectId: string, actorId: string) {
    const access = await this.resolveAccess(projectId, actorId, true);
    const { code, expiresAt } = await createTelegramLinkCode(
      this.linkCodes,
      scopeOf(access),
      actorId,
    );
    return { code, expiresAt, botUsername: this.botUsername(), command: `/link ${code}` };
  }

  async update(
    projectId: string,
    subscriptionId: string,
    actorId: string,
    dto: UpdateProjectTelegramSubscriptionDto,
  ) {
    const access = await this.resolveAccess(projectId, actorId, true);
    if (dto.eventFilter === undefined && dto.status === undefined) {
      throw new BadRequestException('Nothing to update');
    }
    return updateTelegramSubscription(this.em, scopeOf(access), subscriptionId, dto);
  }

  async remove(projectId: string, subscriptionId: string, actorId: string) {
    const access = await this.resolveAccess(projectId, actorId, true);
    return removeTelegramSubscription(this.em, scopeOf(access), subscriptionId);
  }

  /**
   * Read: anyone who can see the project. Manage: workspace owner/admin, lead/admin of
   * the project's team, or the project lead. Hidden projects are reported as missing.
   */
  private async resolveAccess(
    projectId: string,
    actorId: string,
    requireManage = false,
  ): Promise<ProjectIntegrationAccess> {
    const notFound = new NotFoundException(`Project ${projectId} not found`);
    const project = await this.em.findOne(Project, { id: projectId });
    if (!project) throw notFound;

    const [links, accessibleTeamIds, team] = await Promise.all([
      this.em.find(ProjectTeam, { projectId: project.id }),
      this.workspacesService.getAccessibleTeamIds(actorId),
      this.em.findOne(Team, { id: project.teamId }),
    ]);
    const projectTeamIds = new Set([project.teamId, ...links.map((link) => link.teamId)]);
    if (![...projectTeamIds].some((teamId) => accessibleTeamIds.includes(teamId))) {
      throw notFound;
    }
    const workspaceId = team?.workspaceId;
    if (!workspaceId) throw notFound;

    const [workspace, workspaceMembership, teamMembership] = await Promise.all([
      this.em.findOne(Workspace, { id: workspaceId }),
      this.em.findOne(WorkspaceMember, { workspaceId, memberId: actorId }),
      this.em.findOne(TeamMember, { teamId: project.teamId, memberId: actorId }),
    ]);
    const canManage =
      workspace?.ownerId === actorId ||
      project.leadId === actorId ||
      canManageTeamRole(workspaceMembership?.role, teamMembership?.role);
    if (requireManage && !canManage) {
      throw new HttpException(
        'Only workspace admins, team leads, or the project lead can manage Telegram groups',
        HttpStatus.FORBIDDEN,
      );
    }
    return { project, workspaceId, canManage };
  }

  private botUsername() {
    return this.configService.get<string>('app.telegramBotUsername') || null;
  }
}
