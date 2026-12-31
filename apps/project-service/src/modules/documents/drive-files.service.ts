import { AwsS3Service } from '@app/core';
import { EntityManager } from '@mikro-orm/core';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { v7 } from 'uuid';
import { assertLiveFolder, DocumentsAccess, driveKey } from './documents-access';
import { toItemView } from './documents-presenter';
import { DocumentsService } from './documents.service';
import { CreateDriveUploadDto, MAX_DRIVE_FILE_SIZE } from './dto/drive-file.dto';
import { TeamDocument } from '../../data-access';

/** Types a browser can display without running anything. No SVG, no HTML. */
export const PREVIEWABLE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
]);

/** Keeps the name as the user typed it, minus any path and control characters. */
export function cleanFileName(fileName: string) {
  const name = (fileName.split(/[\\/]/).pop() ?? '')
    .normalize('NFC')
    // oxlint-disable-next-line no-control-regex -- control characters are what we strip.
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 255);
  if (!name || name === '.' || name === '..') {
    throw new BadRequestException('A valid file name is required');
  }
  return name;
}

@Injectable()
export class DriveFilesService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: DocumentsAccess,
    private readonly documents: DocumentsService,
    private readonly storage: AwsS3Service,
  ) {}

  async createUpload(dto: CreateDriveUploadDto, memberId: string) {
    if (!this.storage.isConfigured()) {
      throw new ServiceUnavailableException('File storage is not configured');
    }
    const drive = await this.access.resolveDrive(
      memberId,
      dto.workspaceId,
      dto.projectId,
    );
    const name = cleanFileName(dto.fileName);
    // The key never contains the user's file name.
    const { uploadUrl, fileKey } = await this.storage.getPresignedUploadUrl(
      v7(),
      dto.contentType,
      `workspaces/${drive.workspaceId}/drive`,
    );
    const id = v7();

    await this.access.withTreeLock(drive, async (tx, folders) => {
      if (dto.folderId) assertLiveFolder(folders, dto.folderId);
      tx.persist(
        new TeamDocument({
          id,
          ...driveKey(drive),
          folderId: dto.folderId || null,
          kind: 'file',
          name,
          icon: '📎',
          creatorId: memberId,
          fileKey,
          contentType: dto.contentType,
          fileSize: dto.fileSize,
          uploadStatus: 'pending',
        }),
      );
    });

    return { id, uploadUrl };
  }

  /** Publishes the upload once storage confirms the object and its real size. */
  async completeUpload(id: string, memberId: string) {
    const notFound = `Document ${id} not found`;
    const document = await this.em.findOne(TeamDocument, { id }, { refresh: true });
    if (!document || document.kind !== 'file' || document.deletedAt) {
      throw new NotFoundException(notFound);
    }
    const drive = await this.access.assertMember(memberId, document, notFound);

    if (document.uploadStatus !== 'completed') {
      const { size } = await this.readUploaded(document.fileKey!);
      if (size > MAX_DRIVE_FILE_SIZE) {
        await this.storage.deleteObject(document.fileKey!);
        await this.em.nativeDelete(TeamDocument, { id });
        throw new BadRequestException('Files must be 50 MB or smaller');
      }
      document.fileSize = size;
      document.uploadStatus = 'completed';
      await this.em.flush();
    }

    const creators = await this.access.creators(drive, [document.creatorId]);
    return toItemView(document, creators);
  }

  async getDownloadUrl(id: string, memberId: string) {
    const file = await this.getFile(id, memberId);
    return {
      downloadUrl: await this.storage.getPresignedDownloadUrl(
        file.fileKey!,
        file.name,
        file.contentType,
      ),
    };
  }

  async getPreviewUrl(id: string, memberId: string) {
    const file = await this.getFile(id, memberId);
    if (!file.contentType || !PREVIEWABLE_TYPES.has(file.contentType)) {
      throw new BadRequestException('This file type cannot be previewed');
    }
    return {
      previewUrl: await this.storage.getPresignedPreviewUrl(
        file.fileKey!,
        file.contentType,
      ),
    };
  }

  private async getFile(id: string, memberId: string) {
    const { document } = await this.documents.getLive(id, memberId);
    if (document.kind !== 'file') throw new NotFoundException(`File ${id} not found`);
    return document;
  }

  private async readUploaded(fileKey: string) {
    try {
      return await this.storage.getObjectMetadata(fileKey);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new BadRequestException('The uploaded object is not available yet');
    }
  }
}
