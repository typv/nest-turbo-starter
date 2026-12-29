import { EntityManager } from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import { type FolderIndex, indexFolders, isHidden } from './document-tree';
import {
  DocumentFolder,
  Member,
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

/** A folder can receive items only when it is in this tree and not in the trash. */
export function assertLiveFolder(folders: Folders, folderId: string) {
  const folder = folders.get(folderId);
  if (!folder || isHidden(folderId, folders)) {
    throw new NotFoundException(`Folder ${folderId} not found`);
  }
  return folder;
}

/** Workspace scoping shared by every drive service. Outsiders always get a 404. */
@Injectable()
export class DocumentsAccess {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
  ) {}

  /** Accepts a workspace id or slug. */
  async resolveWorkspaceId(memberId: string, requested?: string) {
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

  async assertMember(
    memberId: string,
    workspaceId: string | null | undefined,
    notFoundMessage: string,
  ): Promise<string> {
    const accessible = await this.workspacesService.getAccessibleWorkspaceIds(memberId);
    if (!workspaceId || !accessible.includes(workspaceId)) {
      throw new NotFoundException(notFoundMessage);
    }
    return workspaceId;
  }

  async canPurge(memberId: string, workspaceId: string) {
    const [workspace, membership] = await Promise.all([
      this.em.findOne(Workspace, { id: workspaceId }),
      this.em.findOne(WorkspaceMember, { workspaceId, memberId }),
    ]);
    return workspace?.ownerId === memberId || canManageWorkspaceRole(membership?.role);
  }

  findFolder(id: string) {
    return this.em.findOne(DocumentFolder, { id });
  }

  async loadFolders(workspaceId: string, em: EntityManager = this.em): Promise<Folders> {
    return indexFolders(
      await em.find(DocumentFolder, { workspaceId }, { refresh: true }),
    );
  }

  /**
   * Serializes changes to one workspace tree, so two concurrent moves cannot
   * build a cycle and nothing is created inside a folder being removed.
   */
  withTreeLock<T>(
    workspaceId: string,
    work: (tx: EntityManager, folders: Folders) => Promise<T>,
  ): Promise<T> {
    return this.em.transactional(async (tx) => {
      await (tx as SqlEntityManager).execute(
        'select pg_advisory_xact_lock(hashtext(?))',
        [`drive:${workspaceId}`],
      );
      return work(tx, await this.loadFolders(workspaceId, tx));
    });
  }

  /** Profiles of the creators who belong to this workspace; others stay hidden. */
  async creators(workspaceId: string, creatorIds: (string | undefined)[]) {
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
