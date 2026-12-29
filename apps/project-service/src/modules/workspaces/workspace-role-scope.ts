import { EntityManager } from '@mikro-orm/core';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { WorkspacesService } from './workspaces.service';
import { Workspace, WorkspaceMember } from '../../data-access';
import { canManageWorkspaceRole } from '../access-control';

export interface WorkspaceRoleScope {
  workspace: Workspace;
  /** Workspace owners and admins. */
  canManage: boolean;
}

/**
 * Resolves a workspace id or slug for its members. Guests get a 403; outsiders get
 * the same 404 as for a missing workspace, so they cannot tell whether it exists.
 */
export async function resolveWorkspaceRole(
  em: EntityManager,
  workspacesService: WorkspacesService,
  input: {
    memberId: string;
    workspaceRef: string;
    notFoundMessage: string;
    guestMessage: string;
  },
): Promise<WorkspaceRoleScope> {
  const { memberId, workspaceRef, notFoundMessage, guestMessage } = input;
  const workspace = await em.findOne(Workspace, {
    $or: [{ id: workspaceRef }, { slug: workspaceRef }],
  });
  if (!workspace) throw new NotFoundException(notFoundMessage);

  const membership = await em.findOne(WorkspaceMember, {
    workspaceId: workspace.id,
    memberId,
  });
  const canManage =
    workspace.ownerId === memberId || canManageWorkspaceRole(membership?.role);
  if (canManage || membership?.role === 'Member') return { workspace, canManage };

  const accessible = await workspacesService.getAccessibleWorkspaceIds(memberId);
  if (accessible.includes(workspace.id)) throw new ForbiddenException(guestMessage);
  throw new NotFoundException(notFoundMessage);
}
