import { EntityManager } from '@mikro-orm/core';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { LarkApiClient } from './lark-api.client';
import { describeLarkGroups, linkLarkGroup, listLarkChats } from './lark-group-links';
import {
  type ChatScope,
  removeSubscription,
  updateSubscription,
} from '../integrations/chat-subscriptions';
import { TARGET_EVENT_TYPES } from '../integrations/integration-event-catalog';
import { resolveWorkspaceRole } from '../workspaces/workspace-role-scope';
import { WorkspacesService } from '../workspaces/workspaces.service';

/** Lark groups that follow a workspace's targets, managed by its owner and admins. */
@Injectable()
export class WorkspaceLarkGroupsService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
    private readonly lark: LarkApiClient,
  ) {}

  async get(workspaceRef: string, actorId: string) {
    return describeLarkGroups(this.em, await this.resolveScope(workspaceRef, actorId));
  }

  async listChats(workspaceRef: string, actorId: string) {
    const scope = await this.resolveScope(workspaceRef, actorId);
    return listLarkChats(this.em, this.lark, scope);
  }

  async link(workspaceRef: string, chatId: string, actorId: string) {
    const scope = await this.resolveScope(workspaceRef, actorId);
    return linkLarkGroup(this.em, this.lark, scope, chatId, {
      eventFilter: TARGET_EVENT_TYPES,
      createdBy: actorId,
    });
  }

  async update(
    workspaceRef: string,
    subscriptionId: string,
    actorId: string,
    status: 'active' | 'disabled',
  ) {
    const scope = await this.resolveScope(workspaceRef, actorId);
    return updateSubscription(this.em, scope, subscriptionId, { status });
  }

  async remove(workspaceRef: string, subscriptionId: string, actorId: string) {
    const scope = await this.resolveScope(workspaceRef, actorId);
    return removeSubscription(this.em, scope, subscriptionId);
  }

  /** Accepts an id or slug; the scope always holds the id, which never changes. */
  private async resolveScope(workspaceRef: string, memberId: string): Promise<ChatScope> {
    const forbidden = 'Only workspace admins can manage Lark groups';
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
    return {
      channel: 'lark',
      workspaceId: workspace.id,
      scopeType: 'workspace',
      scopeId: workspace.id,
    };
  }
}
