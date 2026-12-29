import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { v7 } from 'uuid';
import { isHidden, wouldCreateCycle } from './document-tree';
import {
  assertLiveFolder,
  DocumentsAccess,
  type Drive,
  driveKey,
  type Folders,
} from './documents-access';
import { toFolderView } from './documents-presenter';
import { CreateFolderDto, UpdateFolderDto } from './dto/document.dto';
import { DocumentFolder } from '../../data-access';

@Injectable()
export class FoldersService {
  constructor(private readonly access: DocumentsAccess) {}

  /** Every live folder of the drive, flat, for pickers. */
  async list(memberId: string, workspaceRef?: string, projectId?: string) {
    const drive = await this.access.resolveDrive(memberId, workspaceRef, projectId);
    const folders = await this.access.loadFolders(drive);
    const live = [...folders.values()].filter((folder) => !isHidden(folder.id, folders));
    const creators = await this.access.creators(
      drive,
      live.map((folder) => folder.creatorId),
    );
    return live.map((folder) => toFolderView(folder, creators));
  }

  async create(dto: CreateFolderDto, memberId: string) {
    const drive = await this.access.resolveDrive(
      memberId,
      dto.workspaceId,
      dto.projectId,
    );
    const folder = await this.access.withTreeLock(drive, async (tx, folders) => {
      if (dto.parentId) assertLiveFolder(folders, dto.parentId);
      const created = new DocumentFolder({
        id: v7(),
        ...driveKey(drive),
        parentId: dto.parentId || null,
        name: dto.name,
        icon: dto.icon || '📁',
        creatorId: memberId,
      });
      tx.persist(created);
      return created;
    });
    return this.view(drive, folder);
  }

  async update(id: string, dto: UpdateFolderDto, memberId: string) {
    const { drive, folder } = await this.withLiveFolder(
      id,
      memberId,
      (current, folders) => {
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
      },
    );
    return this.view(drive, folder);
  }

  /** Marks only this folder; everything below it is hidden through its ancestor. */
  async trash(id: string, memberId: string) {
    await this.withLiveFolder(id, memberId, (folder) => {
      folder.deletedAt = new Date();
    });
    return { success: true };
  }

  private async view(drive: Drive, folder: DocumentFolder) {
    const creators = await this.access.creators(drive, [folder.creatorId]);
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
    const drive = await this.access.assertMember(memberId, found, notFound);

    const folder = await this.access.withTreeLock(drive, async (_tx, folders) => {
      const current = folders.get(id);
      if (!current || isHidden(id, folders)) throw new NotFoundException(notFound);
      mutate(current, folders);
      return current;
    });
    return { drive, folder };
  }
}
