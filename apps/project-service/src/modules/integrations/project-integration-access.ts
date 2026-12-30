import { EntityManager } from '@mikro-orm/core';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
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

export interface ProjectIntegrationAccess {
  project: Project;
  workspaceId: string;
  canManage: boolean;
}

/** Workspace owner/admin, lead/admin of the project's team, or the project lead. */
export function canManageProject(
  actorId: string,
  scope: {
    project: Pick<Project, 'leadId'>;
    workspaceOwnerId: string | null | undefined;
    workspaceRole: string | null | undefined;
    teamRole: string | null | undefined;
  },
): boolean {
  return (
    scope.workspaceOwnerId === actorId ||
    scope.project.leadId === actorId ||
    canManageTeamRole(scope.workspaceRole, scope.teamRole)
  );
}

/**
 * Who may use a project's settings (chat groups, monitored servers). Read: anyone who
 * can see the project. Manage: see `canManageProject`. Hidden projects are reported as
 * missing.
 */
export async function resolveProjectIntegrationAccess(
  em: EntityManager,
  workspacesService: WorkspacesService,
  projectId: string,
  actorId: string,
  requireManage = false,
): Promise<ProjectIntegrationAccess> {
  const notFound = new NotFoundException(`Project ${projectId} not found`);
  const project = await em.findOne(Project, { id: projectId });
  if (!project) throw notFound;

  const [links, accessibleTeamIds, team] = await Promise.all([
    em.find(ProjectTeam, { projectId: project.id }),
    workspacesService.getAccessibleTeamIds(actorId),
    em.findOne(Team, { id: project.teamId }),
  ]);
  const projectTeamIds = new Set([project.teamId, ...links.map((link) => link.teamId)]);
  if (![...projectTeamIds].some((teamId) => accessibleTeamIds.includes(teamId))) {
    throw notFound;
  }
  const workspaceId = team?.workspaceId;
  if (!workspaceId) throw notFound;

  const [workspace, workspaceMembership, teamMembership] = await Promise.all([
    em.findOne(Workspace, { id: workspaceId }),
    em.findOne(WorkspaceMember, { workspaceId, memberId: actorId }),
    em.findOne(TeamMember, { teamId: project.teamId, memberId: actorId }),
  ]);
  const canManage = canManageProject(actorId, {
    project,
    workspaceOwnerId: workspace?.ownerId,
    workspaceRole: workspaceMembership?.role,
    teamRole: teamMembership?.role,
  });
  if (requireManage && !canManage) {
    throw new ForbiddenException(
      'Only workspace admins, team leads, or the project lead can manage project integrations',
    );
  }
  return { project, workspaceId, canManage };
}
