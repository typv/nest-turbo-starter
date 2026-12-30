import { EntityManager } from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/postgresql';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { type FolderIndex, indexFolders, isHidden } from './document-tree';
import {
  DocumentFolder,
  Member,
  Project,
  ProjectMember,
  Team,
  TeamMember,
  toSafeMember,
  Workspace,
  WorkspaceMember,
} from '../../data-access';
import { canManageWorkspaceRole } from '../access-control';
import { requireWorkspaceSelection } from '../workspaces/workspace-selection';
import { WorkspacesService } from '../workspaces/workspaces.service';

export type Folders = FolderIndex<DocumentFolder>;

/** One separate folder tree: shared by the workspace, or private to a project. */
export interface Drive {
  workspaceId: string;
  projectId: string | null;
}

/**
 * The columns that place a row in a drive. Rows of a project carry no workspace,
 * so a query for the workspace can never return them.
 */
export function driveKey({ workspaceId, projectId }: Drive) {
  return projectId ? { projectId } : { workspaceId };
}

/** A folder can receive items only when it is in this tree and not in the trash. */
export function assertLiveFolder(folders: Folders, folderId: string) {
  const folder = folders.get(folderId);
  if (!folder || isHidden(folderId, folders)) {
    throw new NotFoundException(`Folder ${folderId} not found`);
  }
  return folder;
}

/**
 * Scoping shared by every drive service. Workspace members share one drive. The
 * drive of a project opens only for its lead, its members and workspace admins.
 */
@Injectable()
export class DocumentsAccess {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
  ) {}

  /** A project decides its own workspace, so the workspace is ignored with one. */
  async resolveDrive(
    memberId: string,
    workspaceRef?: string,
    projectId?: string | null,
  ): Promise<Drive> {
    if (!projectId) {
      const workspaceId = await this.resolveWorkspaceId(memberId, workspaceRef);
      return { workspaceId, projectId: null };
    }
    const access = await this.projectAccess(memberId, projectId);
    if (!access) throw new NotFoundException(`Project ${projectId} not found`);
    if (!access.canOpen) {
      throw new ForbiddenException('Only members of this project can open its documents');
    }
    return access.drive;
  }

  /** Accepts a workspace id or slug. */
  private async resolveWorkspaceId(memberId: string, requested?: string) {
    const accessible = await this.workspacesService.getAccessibleWorkspaceIds(memberId);
    if (!requested) return requireWorkspaceSelection(accessible);
    if (accessible.includes(requested)) return requested;

    const workspace = await this.em.findOne(Workspace, {
      $or: [{ id: requested }, { slug: requested }],
    });
    if (!workspace || !accessible.includes(workspace.id)) {
      throw new NotFoundException(`Workspace ${requested} not found`);
    }
    return workspace.id;
  }

  /** The drive of a stored row. Members without access cannot tell that it exists. */
  async assertMember(
    memberId: string,
    row: { workspaceId?: string | null; projectId?: string | null } | null | undefined,
    notFoundMessage: string,
  ): Promise<Drive> {
    if (row?.projectId) {
      const access = await this.projectAccess(memberId, row.projectId);
      if (!access?.canOpen) throw new NotFoundException(notFoundMessage);
      return access.drive;
    }
    const workspaceId = row?.workspaceId;
    const accessible = await this.workspacesService.getAccessibleWorkspaceIds(memberId);
    if (!workspaceId || !accessible.includes(workspaceId)) {
      throw new NotFoundException(notFoundMessage);
    }
    return { workspaceId, projectId: null };
  }

  /** Null when the member cannot see the project at all. */
  private async projectAccess(memberId: string, projectId: string) {
    // Deleted projects are left out by the entity's default filter.
    const project = await this.em.findOne(Project, { id: projectId });
    const team = project && (await this.em.findOne(Team, { id: project.teamId }));
    if (!team?.workspaceId) return null;
    const accessible = await this.workspacesService.getAccessibleWorkspaceIds(memberId);
    if (!accessible.includes(team.workspaceId)) return null;

    const canOpen =
      project!.leadId === memberId ||
      Boolean(await this.em.findOne(ProjectMember, { projectId, memberId })) ||
      (await this.isWorkspaceAdmin(memberId, team.workspaceId));
    return { drive: { workspaceId: team.workspaceId, projectId }, canOpen };
  }

  /** The projects of a workspace that pass the same rule as `projectAccess`. */
  async openProjectIds(memberId: string, workspaceRef?: string): Promise<string[]> {
    const workspaceId = await this.resolveWorkspaceId(memberId, workspaceRef);
    const teams = await this.em.find(Team, { workspaceId });
    const projects = await this.em.find(
      Project,
      { teamId: { $in: teams.map((team) => team.id) } },
      { fields: ['id', 'leadId'] },
    );
    if (await this.isWorkspaceAdmin(memberId, workspaceId)) {
      return projects.map((project) => project.id);
    }
    const memberships = await this.em.find(ProjectMember, {
      memberId,
      projectId: { $in: projects.map((project) => project.id) },
    });
    const joined = new Set(memberships.map((membership) => membership.projectId));
    return projects
      .filter((project) => project.leadId === memberId || joined.has(project.id))
      .map((project) => project.id);
  }

  canPurge(memberId: string, { workspaceId }: Drive) {
    return this.isWorkspaceAdmin(memberId, workspaceId);
  }

  private async isWorkspaceAdmin(memberId: string, workspaceId: string) {
    const [workspace, membership] = await Promise.all([
      this.em.findOne(Workspace, { id: workspaceId }),
      this.em.findOne(WorkspaceMember, { workspaceId, memberId }),
    ]);
    return workspace?.ownerId === memberId || canManageWorkspaceRole(membership?.role);
  }

  findFolder(id: string) {
    return this.em.findOne(DocumentFolder, { id });
  }

  async loadFolders(drive: Drive, em: EntityManager = this.em): Promise<Folders> {
    return indexFolders(
      await em.find(DocumentFolder, driveKey(drive), { refresh: true }),
    );
  }

  /**
   * Serializes changes to one drive, so two concurrent moves cannot
   * build a cycle and nothing is created inside a folder being removed.
   */
  withTreeLock<T>(
    drive: Drive,
    work: (tx: EntityManager, folders: Folders) => Promise<T>,
  ): Promise<T> {
    return this.em.transactional(async (tx) => {
      await (tx as SqlEntityManager).execute(
        'select pg_advisory_xact_lock(hashtext(?))',
        [`drive:${drive.projectId ?? drive.workspaceId}`],
      );
      return work(tx, await this.loadFolders(drive, tx));
    });
  }

  /** Profiles of the creators who belong to this workspace; others stay hidden. */
  async creators({ workspaceId }: Drive, creatorIds: (string | undefined)[]) {
    const ids = [...new Set(creatorIds.filter((id): id is string => Boolean(id)))];
    if (ids.length === 0) return new Map<string, ReturnType<typeof toSafeMember>>();

    const [workspace, workspaceMembers, teams] = await Promise.all([
      this.em.findOne(Workspace, { id: workspaceId }),
      this.em.find(WorkspaceMember, { workspaceId, memberId: { $in: ids } }),
      this.em.find(Team, { workspaceId }),
    ]);
    const teamMembers = teams.length
      ? await this.em.find(TeamMember, {
          teamId: { $in: teams.map((team) => team.id) },
          memberId: { $in: ids },
        })
      : [];

    const visible = new Set([
      ...workspaceMembers.map((membership) => membership.memberId),
      ...teamMembers.map((membership) => membership.memberId),
    ]);
    if (workspace?.ownerId && ids.includes(workspace.ownerId)) {
      visible.add(workspace.ownerId);
    }

    const members = visible.size
      ? await this.em.find(Member, { id: { $in: [...visible] } })
      : [];
    return new Map(members.map((member) => [member.id, toSafeMember(member)]));
  }
}
