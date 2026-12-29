import { EntityManager } from '@mikro-orm/core';
import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  resolveWorkspaceRole,
  type WorkspaceRoleScope,
} from '../workspaces/workspace-role-scope';
import { WorkspacesService } from '../workspaces/workspaces.service';

/** Members see the targets of their workspace; only owners and admins change them. */
@Injectable()
export class TargetsAccess {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
  ) {}

  /** Accepts a workspace id or slug. */
  view(
    memberId: string,
    workspaceRef: string,
    notFoundMessage = `Workspace ${workspaceRef} not found`,
  ): Promise<WorkspaceRoleScope> {
    return resolveWorkspaceRole(this.em, this.workspacesService, {
      memberId,
      workspaceRef,
      notFoundMessage,
      guestMessage: 'Guests cannot access targets',
    });
  }

  async manage(
    memberId: string,
    workspaceRef: string,
    notFoundMessage?: string,
  ): Promise<WorkspaceRoleScope> {
    const scope = await this.view(memberId, workspaceRef, notFoundMessage);
    if (!scope.canManage) {
      throw new ForbiddenException('Only workspace admins can manage targets');
    }
    return scope;
  }
}
