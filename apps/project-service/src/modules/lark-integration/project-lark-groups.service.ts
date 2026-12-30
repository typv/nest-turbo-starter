import { EntityManager } from '@mikro-orm/core';
import { Injectable } from '@nestjs/common';
import { LarkApiClient } from './lark-api.client';
import { describeLarkGroups, linkLarkGroup, listLarkChats } from './lark-group-links';
import {
  type ChatScope,
  removeSubscription,
  updateSubscription,
} from '../integrations/chat-subscriptions';
import { SERVER_EVENT_TYPES } from '../integrations/integration-event-catalog';
import {
  type ProjectIntegrationAccess,
  resolveProjectIntegrationAccess,
} from '../integrations/project-integration-access';
import { WorkspacesService } from '../workspaces/workspaces.service';

function scopeOf({ project, workspaceId }: ProjectIntegrationAccess): ChatScope {
  return { channel: 'lark', workspaceId, scopeType: 'project', scopeId: project.id };
}

/** Lark groups that are told when a server of a project goes down or comes back. */
@Injectable()
export class ProjectLarkGroupsService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
    private readonly lark: LarkApiClient,
  ) {}

  async get(projectId: string, actorId: string) {
    const access = await this.access(projectId, actorId);
    const groups = await describeLarkGroups(this.em, scopeOf(access));
    return { canManage: access.canManage, ...groups };
  }

  async listChats(projectId: string, actorId: string) {
    const access = await this.access(projectId, actorId, true);
    return listLarkChats(this.em, this.lark, scopeOf(access));
  }

  async link(projectId: string, chatId: string, actorId: string) {
    const access = await this.access(projectId, actorId, true);
    return linkLarkGroup(this.em, this.lark, scopeOf(access), chatId, {
      eventFilter: SERVER_EVENT_TYPES,
      createdBy: actorId,
    });
  }

  async update(
    projectId: string,
    subscriptionId: string,
    actorId: string,
    status: 'active' | 'disabled',
  ) {
    const access = await this.access(projectId, actorId, true);
    return updateSubscription(this.em, scopeOf(access), subscriptionId, { status });
  }

  async remove(projectId: string, subscriptionId: string, actorId: string) {
    const access = await this.access(projectId, actorId, true);
    return removeSubscription(this.em, scopeOf(access), subscriptionId);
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
