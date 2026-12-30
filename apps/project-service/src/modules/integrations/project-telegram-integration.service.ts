import { EntityManager } from '@mikro-orm/core';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type ChatScope,
  createTelegramLinkCode,
  listSubscriptions,
  removeSubscription,
  updateSubscription,
} from './chat-subscriptions';
import { UpdateProjectTelegramSubscriptionDto } from './dto/update-project-telegram-subscription.dto';
import {
  DEFAULT_INTEGRATION_EVENT_FILTER,
  INTEGRATION_EVENT_TYPES,
} from './integration-event-catalog';
import { IntegrationLinkCodeService } from './integration-link-code.service';
import {
  type ProjectIntegrationAccess,
  resolveProjectIntegrationAccess,
} from './project-integration-access';
import { WorkspacesService } from '../workspaces/workspaces.service';

function scopeOf({ project, workspaceId }: ProjectIntegrationAccess): ChatScope {
  return { channel: 'telegram', workspaceId, scopeType: 'project', scopeId: project.id };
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
    const subscriptions = await listSubscriptions(this.em, scopeOf(access));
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
    return updateSubscription(this.em, scopeOf(access), subscriptionId, dto);
  }

  async remove(projectId: string, subscriptionId: string, actorId: string) {
    const access = await this.resolveAccess(projectId, actorId, true);
    return removeSubscription(this.em, scopeOf(access), subscriptionId);
  }

  private resolveAccess(projectId: string, actorId: string, requireManage = false) {
    return resolveProjectIntegrationAccess(
      this.em,
      this.workspacesService,
      projectId,
      actorId,
      requireManage,
    );
  }

  private botUsername() {
    return this.configService.get<string>('app.telegramBotUsername') || null;
  }
}
