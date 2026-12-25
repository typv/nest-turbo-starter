import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { v7 } from 'uuid';
import { isHidden, wouldCreateCycle } from './document-tree';
import { assertLiveFolder, DocumentsAccess, type Folders } from './documents-access';
import { toFolderView } from './documents-presenter';
import { CreateFolderDto, UpdateFolderDto } from './dto/document.dto';
import { DocumentFolder } from '../../data-access';

@Injectable()
export class FoldersService {
  constructor(private readonly access: DocumentsAccess) {}

  /** Every live folder of the workspace, flat, for pickers. */
  async list(memberId: string, workspaceRef?: string) {
    const workspaceId = await this.access.resolveWorkspaceId(memberId, workspaceRef);
    const folders = await this.access.loadFolders(workspaceId);
    const live = [...folders.values()].filter((folder) => !isHidden(folder.id, folders));
    const creators = await this.access.creators(
      workspaceId,
      live.map((folder) => folder.creatorId),
    );
    return live.map((folder) => toFolderView(folder, creators));
  }

  async create(dto: CreateFolderDto, memberId: string) {
    const workspaceId = await this.access.resolveWorkspaceId(memberId, dto.workspaceId);
    const folder = await this.access.withTreeLock(workspaceId, async (tx, folders) => {
      if (dto.parentId) assertLiveFolder(folders, dto.parentId);
      const created = new DocumentFolder({
        id: v7(),
        workspaceId,
        parentId: dto.parentId || null,
        name: dto.name,
        icon: dto.icon || '📁',
        creatorId: memberId,
      });
      tx.persist(created);
      return created;
    });
    return this.view(folder);
  }

  async update(id: string, dto: UpdateFolderDto, memberId: string) {
    const folder = await this.withLiveFolder(id, memberId, (current, folders) => {
      if (dto.parentId !== undefined) {
        const parentId = dto.parentId || null;
        if (parentId) {
          assertLiveFolder(folders, parentId);
          if (wouldCreateCycle(current.id, parentId, folders)) {
            throw new BadRequestException('A folder cannot be moved into itself');
          }
        }
        current.parentId = parentId;
      }
      if (dto.name !== undefined) current.name = dto.name;
      if (dto.icon !== undefined) current.icon = dto.icon;
    });
    return this.view(folder);
  }

  /** Marks only this folder; everything below it is hidden through its ancestor. */
  async trash(id: string, memberId: string) {
    await this.withLiveFolder(id, memberId, (folder) => {
      folder.deletedAt = new Date();
    });
    return { success: true };
  }

  private async view(folder: DocumentFolder) {
    const creators = await this.access.creators(folder.workspaceId!, [folder.creatorId]);
    return toFolderView(folder, creators);
  }

  private async withLiveFolder(
    id: string,
    memberId: string,
    mutate: (folder: DocumentFolder, folders: Folders) => void,
  ) {
    const notFound = `Folder ${id} not found`;
    const found = await this.access.findFolder(id);
    if (!found) throw new NotFoundException(notFound);
    const workspaceId = await this.access.assertMember(
      memberId,
      found.workspaceId,
      notFound,
    );

    return this.access.withTreeLock(workspaceId, async (_tx, folders) => {
      const folder = folders.get(id);
      if (!folder || isHidden(id, folders)) throw new NotFoundException(notFound);
      mutate(folder, folders);
      return folder;
    });
  }
}
