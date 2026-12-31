import { EntityManager } from '@mikro-orm/core';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v7 } from 'uuid';
import { breadcrumbs, isHidden } from './document-tree';
import {
  assertLiveFolder,
  DocumentsAccess,
  driveKey,
  type Folders,
} from './documents-access';
import { toFolderView, toItemView } from './documents-presenter';
import { removedDrawings } from './drawing-references';
import { CreateDocumentDto, UpdateDocumentDto } from './dto/document.dto';
import { DocumentDrawing, TeamDocument } from '../../data-access';

/** Uploads that were presigned but never completed are not items yet. */
export const COMPLETED_ONLY = {
  $or: [{ uploadStatus: null }, { uploadStatus: 'completed' as const }],
};

/** Its tab would turn up empty, and a restore could leave the project with two. */
function assertNotArchitecture(document: TeamDocument, action: string) {
  if (document.purpose === 'architecture') {
    throw new BadRequestException(`The architecture page cannot be ${action}`);
  }
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: DocumentsAccess,
  ) {}

  async browse(
    memberId: string,
    workspaceRef?: string,
    folderId?: string,
    projectId?: string,
  ) {
    const drive = await this.access.resolveDrive(memberId, workspaceRef, projectId);
    const folders = await this.access.loadFolders(drive);
    if (folderId) assertLiveFolder(folders, folderId);
    const parentId = folderId || null;

    const childFolders = [...folders.values()].filter(
      (folder) => (folder.parentId ?? null) === parentId && !folder.deletedAt,
    );
    const documents = await this.em.find(
      TeamDocument,
      { ...driveKey(drive), folderId: parentId, deletedAt: null, ...COMPLETED_ONLY },
      { orderBy: { name: 'asc' }, exclude: ['content'] },
    );
    const creators = await this.access.creators(drive, [
      ...childFolders.map((folder) => folder.creatorId),
      ...documents.map((document) => document.creatorId),
    ]);

    return {
      ...drive,
      canPurge: await this.access.canPurge(memberId, drive),
      breadcrumbs: breadcrumbs(parentId, folders),
      folders: childFolders
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((folder) => toFolderView(folder, creators)),
      items: documents.map((document) => toItemView(document as TeamDocument, creators)),
    };
  }

  async listOpenProjects(memberId: string, workspaceRef?: string) {
    return { projectIds: await this.access.openProjectIds(memberId, workspaceRef) };
  }

  async findOne(id: string, memberId: string) {
    const { document, folders, drive } = await this.getLive(id, memberId);
    const creators = await this.access.creators(drive, [document.creatorId]);
    return {
      ...toItemView(document, creators),
      ...drive,
      content: document.content ?? '',
      contentVersion: document.contentVersion,
      breadcrumbs: breadcrumbs(document.folderId, folders),
    };
  }

  async createDocument(dto: CreateDocumentDto, creatorId: string) {
    const drive = await this.access.resolveDrive(
      creatorId,
      dto.workspaceId,
      dto.projectId,
    );
    const id = v7();
    await this.access.withTreeLock(drive, async (tx, folders) => {
      if (dto.folderId) assertLiveFolder(folders, dto.folderId);
      tx.persist(
        new TeamDocument({
          id,
          ...driveKey(drive),
          folderId: dto.folderId || null,
          name: dto.name,
          icon: dto.icon || '📄',
          creatorId,
          pinned: dto.pinned ?? false,
          content: dto.content,
        }),
      );
    });
    return this.findOne(id, creatorId);
  }

  async updateDocument(id: string, dto: UpdateDocumentDto, memberId: string) {
    if (dto.content !== undefined && dto.baseContentVersion === undefined) {
      throw new BadRequestException('baseContentVersion is required with content');
    }

    await this.withLiveDocument(id, memberId, async (tx, document, folders) => {
      if (dto.content !== undefined) {
        if (document.kind !== 'page') {
          throw new BadRequestException('Only pages have editable content');
        }
        if (document.contentVersion !== dto.baseContentVersion) {
          throw new ConflictException('This page was changed by someone else');
        }
        if (!dto.allowDrawingRemoval) {
          await this.assertDrawingsKept(tx, document, dto.content);
        }
        document.content = dto.content;
        document.contentVersion += 1;
      }
      if (dto.folderId !== undefined) {
        if (dto.folderId) {
          assertNotArchitecture(document, 'moved to a folder');
          assertLiveFolder(folders, dto.folderId);
        }
        document.folderId = dto.folderId || null;
      }
      if (dto.name !== undefined) document.name = dto.name;
      if (dto.icon !== undefined) document.icon = dto.icon;
      if (dto.pinned !== undefined) document.pinned = dto.pinned;
    });
    return this.findOne(id, memberId);
  }

  async deleteDocument(id: string, memberId: string) {
    await this.withLiveDocument(id, memberId, async (_tx, document) => {
      assertNotArchitecture(document, 'moved to the trash');
      document.deletedAt = new Date();
    });
    return { success: true };
  }

  /** A completed, not trashed item of a drive the member can open. */
  async getLive(id: string, memberId: string) {
    const notFound = `Document ${id} not found`;
    const document = await this.em.findOne(TeamDocument, { id }, { refresh: true });
    if (!document) throw new NotFoundException(notFound);
    const drive = await this.access.assertMember(memberId, document, notFound);
    const folders = await this.access.loadFolders(drive);
    this.assertVisible(document, folders, notFound);
    return { document, folders, drive };
  }

  /** Tools replace the whole text, so a drawing left out by mistake must not vanish. */
  private async assertDrawingsKept(
    tx: EntityManager,
    document: TeamDocument,
    content: string,
  ) {
    const removed = removedDrawings(document.content ?? '', content);
    if (removed.length === 0) return;
    const drawings = await tx.find(
      DocumentDrawing,
      { documentId: document.id, id: { $in: removed } },
      { fields: ['id'] },
    );
    if (drawings.length === 0) return;
    const ids = drawings.map((drawing) => drawing.id).join(', ');
    throw new BadRequestException(
      `The new content leaves out drawings of this page. Keep their \`\`\`excalidraw blocks: ${ids}`,
    );
  }

  private assertVisible(document: TeamDocument, folders: Folders, notFound: string) {
    if (
      document.deletedAt ||
      document.uploadStatus === 'pending' ||
      isHidden(document.folderId, folders)
    ) {
      throw new NotFoundException(notFound);
    }
  }

  /** Re-reads the item under the tree lock before changing it. */
  private async withLiveDocument(
    id: string,
    memberId: string,
    mutate: (
      tx: EntityManager,
      document: TeamDocument,
      folders: Folders,
    ) => Promise<void>,
  ) {
    const { drive } = await this.getLive(id, memberId);
    await this.access.withTreeLock(drive, async (tx, folders) => {
      const notFound = `Document ${id} not found`;
      const document = await tx.findOne(TeamDocument, { id }, { refresh: true });
      if (!document) throw new NotFoundException(notFound);
      this.assertVisible(document, folders, notFound);
      await mutate(tx, document, folders);
    });
  }
}
