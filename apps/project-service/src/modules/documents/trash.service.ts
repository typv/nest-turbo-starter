import { AwsS3Service } from '@app/core';
import { EntityManager } from '@mikro-orm/core';
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { breadcrumbs, descendantIds, isHidden } from './document-tree';
import { DocumentsAccess } from './documents-access';
import { toFolderView, toItemView } from './documents-presenter';
import { COMPLETED_ONLY } from './documents.service';
import { DocumentFolder, TeamDocument } from '../../data-access';

@Injectable()
export class TrashService {
  private readonly logger = new Logger(TrashService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly access: DocumentsAccess,
    private readonly storage: AwsS3Service,
  ) {}

  /** Only what was deleted itself; contents of a trashed folder travel with it. */
  async list(memberId: string, workspaceRef?: string) {
    const workspaceId = await this.access.resolveWorkspaceId(memberId, workspaceRef);
    const folders = await this.access.loadFolders(workspaceId);
    const trashedFolders = [...folders.values()].filter((folder) => folder.deletedAt);
    const documents = await this.em.find(
      TeamDocument,
      { workspaceId, deletedAt: { $ne: null }, ...COMPLETED_ONLY },
      { exclude: ['content'], refresh: true },
    );
    const creators = await this.access.creators(workspaceId, [
      ...trashedFolders.map((folder) => folder.creatorId),
      ...documents.map((document) => document.creatorId),
    ]);

    const entries = [
      ...trashedFolders.map((folder) => ({
        type: 'folder' as const,
        entry: toFolderView(folder, creators),
        path: breadcrumbs(folder.parentId, folders),
        deletedAt: folder.deletedAt!.toISOString(),
      })),
      ...documents.map((document) => ({
        type: 'document' as const,
        entry: toItemView(document as TeamDocument, creators),
        path: breadcrumbs(document.folderId, folders),
        deletedAt: document.deletedAt!.toISOString(),
      })),
    ].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));

    return { canPurge: await this.access.canPurge(memberId, workspaceId), entries };
  }

  /** Goes back where it was, or to the root when that place is gone. */
  async restoreFolder(id: string, memberId: string) {
    const workspaceId = await this.assertFolderMember(id, memberId);
    await this.access.withTreeLock(workspaceId, async (_tx, folders) => {
      const folder = folders.get(id);
      if (!folder?.deletedAt) throw new NotFoundException(`Folder ${id} not found`);
      folder.deletedAt = null;
      const parentId = folder.parentId;
      if (parentId && (!folders.has(parentId) || isHidden(parentId, folders))) {
        folder.parentId = null;
      }
    });
    return { success: true };
  }

  async restoreDocument(id: string, memberId: string) {
    const workspaceId = await this.assertDocumentMember(id, memberId);
    await this.access.withTreeLock(workspaceId, async (tx, folders) => {
      const document = await tx.findOne(TeamDocument, { id }, { refresh: true });
      if (!document?.deletedAt) throw new NotFoundException(`Document ${id} not found`);
      document.deletedAt = null;
      const folderId = document.folderId;
      if (folderId && (!folders.has(folderId) || isHidden(folderId, folders))) {
        document.folderId = null;
      }
    });
    return { success: true };
  }

  async purgeFolder(id: string, memberId: string) {
    const workspaceId = await this.assertFolderMember(id, memberId);
    await this.assertCanPurge(memberId, workspaceId);

    const fileKeys = await this.access.withTreeLock(workspaceId, async (tx, folders) => {
      if (!folders.get(id)?.deletedAt) {
        throw new NotFoundException(`Folder ${id} not found in the trash`);
      }
      const folderIds = [id, ...descendantIds(id, folders)];
      const where = { workspaceId, folderId: { $in: folderIds } };
      const documents = await tx.find(TeamDocument, where, { exclude: ['content'] });
      const keys = documents.flatMap((document) => document.fileKey ?? []);
      await tx.nativeDelete(TeamDocument, where);
      await tx.nativeDelete(DocumentFolder, { workspaceId, id: { $in: folderIds } });
      return keys;
    });
    await this.deleteObjects(fileKeys);
    return { success: true };
  }

  async purgeDocument(id: string, memberId: string) {
    const workspaceId = await this.assertDocumentMember(id, memberId);
    await this.assertCanPurge(memberId, workspaceId);

    const fileKeys = await this.access.withTreeLock(workspaceId, async (tx) => {
      const document = await tx.findOne(TeamDocument, { id }, { refresh: true });
      if (!document?.deletedAt) {
        throw new NotFoundException(`Document ${id} not found in the trash`);
      }
      await tx.nativeDelete(TeamDocument, { id });
      return document.fileKey ? [document.fileKey] : [];
    });
    await this.deleteObjects(fileKeys);
    return { success: true };
  }

  private async assertFolderMember(id: string, memberId: string) {
    const folder = await this.access.findFolder(id);
    return this.access.assertMember(
      memberId,
      folder?.workspaceId,
      `Folder ${id} not found`,
    );
  }

  private async assertDocumentMember(id: string, memberId: string) {
    const document = await this.em.findOne(TeamDocument, { id }, { refresh: true });
    return this.access.assertMember(
      memberId,
      document?.workspaceId,
      `Document ${id} not found`,
    );
  }

  private async assertCanPurge(memberId: string, workspaceId: string) {
    if (!(await this.access.canPurge(memberId, workspaceId))) {
      throw new ForbiddenException('Only workspace admins can delete permanently');
    }
  }

  /** Runs after the rows are gone; a leftover object is logged, never restored. */
  private async deleteObjects(fileKeys: string[]) {
    const results = await Promise.allSettled(
      fileKeys.map((fileKey) => this.storage.deleteObject(fileKey)),
    );
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        this.logger.error(`Could not delete stored object ${fileKeys[index]}`);
      }
    });
  }
}
