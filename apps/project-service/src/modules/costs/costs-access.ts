import { EntityManager } from '@mikro-orm/core';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type CostBill, Project, Team } from '../../data-access';
import { resolveWorkspaceRole } from '../workspaces/workspace-role-scope';
import { WorkspacesService } from '../workspaces/workspaces.service';

export interface CostScope {
  workspaceId: string;
  /** Bills without a project are visible to workspace managers only. */
  canManageShared: boolean;
}

/**
 * Every member except guests works with the costs of every project. Outsiders
 * get a 404, so they cannot tell whether an id exists.
 */
@Injectable()
export class CostsAccess {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
  ) {}

  /** Accepts a workspace id or slug. */
  async resolveScope(
    memberId: string,
    workspaceRef: string,
    notFoundMessage = `Workspace ${workspaceRef} not found`,
  ): Promise<CostScope> {
    const { workspace, canManage } = await resolveWorkspaceRole(
      this.em,
      this.workspacesService,
      {
        memberId,
        workspaceRef,
        notFoundMessage,
        guestMessage: 'Guests cannot access costs',
      },
    );
    return { workspaceId: workspace.id, canManageShared: canManage };
  }

  /** Checks that this member may see a bill. */
  async assertVisible(memberId: string, bill: CostBill): Promise<CostScope> {
    const notFound = `Bill ${bill.id} not found`;
    const scope = await this.resolveScope(memberId, bill.workspaceId, notFound);
    if (!bill.projectId && !scope.canManageShared) throw new NotFoundException(notFound);
    return scope;
  }

  /** Checks that a bill may be changed by this member. */
  async assertEditable(memberId: string, bill: CostBill): Promise<CostScope> {
    const scope = await this.assertVisible(memberId, bill);
    // Deleted projects are left out by the entity's default filter.
    if (bill.projectId && !(await this.em.findOne(Project, { id: bill.projectId }))) {
      throw new BadRequestException('Bills of a deleted project are read-only');
    }
    return scope;
  }

  /** Checks where a bill is about to be stored. */
  async assertTarget(scope: CostScope, projectId: string | null) {
    if (!projectId) {
      if (scope.canManageShared) return;
      throw new ForbiddenException('Only workspace admins can manage shared bills');
    }
    const project = await this.em.findOne(Project, { id: projectId });
    const team = project && (await this.em.findOne(Team, { id: project.teamId }));
    if (!team || team.workspaceId !== scope.workspaceId) {
      throw new NotFoundException(`Project ${projectId} not found`);
    }
  }
}
