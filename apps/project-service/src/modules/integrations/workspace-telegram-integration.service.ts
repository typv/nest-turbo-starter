import { EntityManager } from '@mikro-orm/core';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IntegrationLinkCodeService } from './integration-link-code.service';
import {
  createTelegramLinkCode,
  listTelegramSubscriptions,
  removeTelegramSubscription,
  type TelegramScope,
  updateTelegramSubscription,
} from './telegram-subscriptions';
import { resolveWorkspaceRole } from '../workspaces/workspace-role-scope';
import { WorkspacesService } from '../workspaces/workspaces.service';

/** Telegram groups that follow a workspace's targets, managed by its owner and admins. */
@Injectable()
export class WorkspaceTelegramIntegrationService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
    private readonly linkCodes: IntegrationLinkCodeService,
    private readonly configService: ConfigService,
  ) {}

  async list(workspaceRef: string, actorId: string) {
    const scope = await this.resolveScope(workspaceRef, actorId);
    return {
      canManage: true,
      botUsername: this.botUsername(),
      subscriptions: await listTelegramSubscriptions(this.em, scope),
    };
  }

  async createLinkCode(workspaceRef: string, actorId: string) {
    const scope = await this.resolveScope(workspaceRef, actorId);
    const { code, expiresAt } = await createTelegramLinkCode(
      this.linkCodes,
      scope,
      actorId,
    );
    return { code, expiresAt, botUsername: this.botUsername(), command: `/link ${code}` };
  }

  async update(
    workspaceRef: string,
    subscriptionId: string,
    actorId: string,
    status: 'active' | 'disabled',
  ) {
    const scope = await this.resolveScope(workspaceRef, actorId);
    return updateTelegramSubscription(this.em, scope, subscriptionId, { status });
  }

  async remove(workspaceRef: string, subscriptionId: string, actorId: string) {
    const scope = await this.resolveScope(workspaceRef, actorId);
    return removeTelegramSubscription(this.em, scope, subscriptionId);
  }

  /** Accepts an id or slug; the scope always holds the id, which never changes. */
  private async resolveScope(
    workspaceRef: string,
    memberId: string,
  ): Promise<TelegramScope> {
    const forbidden = 'Only workspace admins can manage Telegram groups';
    const { workspace, canManage } = await resolveWorkspaceRole(
      this.em,
      this.workspacesService,
      {
        memberId,
        workspaceRef,
        notFoundMessage: `Workspace ${workspaceRef} not found`,
        guestMessage: forbidden,
      },
    );
    if (!canManage) throw new ForbiddenException(forbidden);
    return { workspaceId: workspace.id, scopeType: 'workspace', scopeId: workspace.id };
  }

  private botUsername() {
    return this.configService.get<string>('app.telegramBotUsername') || null;
  }
}
