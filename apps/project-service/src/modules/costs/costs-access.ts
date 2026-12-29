import { EntityManager } from '@mikro-orm/core';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type Cost, Project, Team, Workspace, WorkspaceMember } from '../../data-access';
import { canManageWorkspaceRole } from '../access-control';
import { WorkspacesService } from '../workspaces/workspaces.service';

export interface CostScope {
  workspaceId: string;
  /** Costs without a project are visible to workspace managers only. */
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
    const workspace = await this.em.findOne(Workspace, {
      $or: [{ id: workspaceRef }, { slug: workspaceRef }],
    });
    if (!workspace) throw new NotFoundException(notFoundMessage);

    const membership = await this.em.findOne(WorkspaceMember, {
      workspaceId: workspace.id,
      memberId,
    });
    const canManageShared =
      workspace.ownerId === memberId || canManageWorkspaceRole(membership?.role);
    if (canManageShared || membership?.role === 'Member') {
      return { workspaceId: workspace.id, canManageShared };
    }

    const accessible = await this.workspacesService.getAccessibleWorkspaceIds(memberId);
    if (accessible.includes(workspace.id)) {
      throw new ForbiddenException('Guests cannot access costs');
    }
    throw new NotFoundException(notFoundMessage);
  }

  /** Checks that a cost may be changed by this member. */
  async assertEditable(memberId: string, cost: Cost): Promise<CostScope> {
    const notFound = `Cost ${cost.id} not found`;
    const scope = await this.resolveScope(memberId, cost.workspaceId, notFound);
    if (!cost.projectId) {
      if (!scope.canManageShared) throw new NotFoundException(notFound);
      return scope;
    }
    // Deleted projects are left out by the entity's default filter.
    if (!(await this.em.findOne(Project, { id: cost.projectId }))) {
      throw new BadRequestException('Costs of a deleted project are read-only');
    }
    return scope;
  }

  /** Checks where a cost is about to be stored. */
  async assertTarget(scope: CostScope, projectId: string | null) {
    if (!projectId) {
      if (scope.canManageShared) return;
      throw new ForbiddenException('Only workspace admins can manage shared costs');
    }
    const project = await this.em.findOne(Project, { id: projectId });
    const team = project && (await this.em.findOne(Team, { id: project.teamId }));
    if (!team || team.workspaceId !== scope.workspaceId) {
      throw new NotFoundException(`Project ${projectId} not found`);
    }
  }
}
