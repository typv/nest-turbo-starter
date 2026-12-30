import { AwsS3Service } from '@app/core';
import { EntityManager } from '@mikro-orm/core';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { v7 } from 'uuid';
import { CostsAccess } from './costs-access';
import { CreateBillFileDto } from './dto/cost.dto';
import { CostBill, CostBillFile } from '../../data-access';
import { cleanFileName, PREVIEWABLE_TYPES } from '../documents/drive-files.service';
import { MAX_DRIVE_FILE_SIZE } from '../documents/dto/drive-file.dto';

export const MAX_FILES_PER_BILL = 10;

function toFileView({ id, name, contentType, fileSize }: CostBillFile) {
  return { id, name, contentType, fileSize };
}

/** Files that prove a bill. Whoever can see or change the bill can do so with its files. */
@Injectable()
export class CostFilesService {
  private readonly logger = new Logger(CostFilesService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly access: CostsAccess,
    private readonly storage: AwsS3Service,
  ) {}

  /** Completed files, oldest first. */
  async findByBill(billIds: string[]) {
    const files = billIds.length
      ? await this.em.find(
          CostBillFile,
          { billId: { $in: billIds }, status: 'completed' },
          { orderBy: { createdAt: 'asc', id: 'asc' } },
        )
      : [];
    const byBill = Map.groupBy(files, (file) => file.billId);
    return new Map([...byBill].map(([billId, group]) => [billId, group.map(toFileView)]));
  }

  async createUpload(billId: string, dto: CreateBillFileDto, memberId: string) {
    if (!this.storage.isConfigured()) {
      throw new ServiceUnavailableException('File storage is not configured');
    }
    const bill = await this.em.findOne(CostBill, { id: billId }, { refresh: true });
    if (!bill) throw new NotFoundException(`Bill ${billId} not found`);
    await this.access.assertEditable(memberId, bill);
    const name = cleanFileName(dto.fileName);
    if (
      (await this.em.count(CostBillFile, { billId, status: 'completed' })) >=
      MAX_FILES_PER_BILL
    ) {
      throw new BadRequestException(`A bill has at most ${MAX_FILES_PER_BILL} files`);
    }

    // The key never contains the user's file name.
    const { uploadUrl, fileKey } = await this.storage.getPresignedUploadUrl(
      v7(),
      dto.contentType,
      `workspaces/${bill.workspaceId}/bills`,
    );
    const file = new CostBillFile({
      id: v7(),
      billId,
      name,
      contentType: dto.contentType,
      fileSize: dto.fileSize,
      fileKey,
      uploaderId: memberId,
    });
    this.em.persist(file);
    await this.em.flush();
    return { id: file.id, uploadUrl };
  }

  /** Publishes the file once storage confirms the object and its real size. */
  async completeUpload(id: string, memberId: string) {
    const { file, bill } = await this.getFile(id);
    await this.access.assertEditable(memberId, bill);
    if (file.status !== 'completed') {
      const { size } = await this.readUploaded(file.fileKey);
      if (size > MAX_DRIVE_FILE_SIZE) {
        await this.em.nativeDelete(CostBillFile, { id });
        await this.deleteObjects([file.fileKey]);
        throw new BadRequestException('Files must be 25 MB or smaller');
      }
      file.fileSize = size;
      file.status = 'completed';
      await this.em.flush();
    }
    return toFileView(file);
  }

  async getDownloadUrl(id: string, memberId: string) {
    const file = await this.getVisibleFile(id, memberId);
    return {
      downloadUrl: await this.storage.getPresignedDownloadUrl(
        file.fileKey,
        file.name,
        file.contentType,
      ),
    };
  }

  async getPreviewUrl(id: string, memberId: string) {
    const file = await this.getVisibleFile(id, memberId);
    if (!PREVIEWABLE_TYPES.has(file.contentType)) {
      throw new BadRequestException('This file type cannot be previewed');
    }
    return {
      previewUrl: await this.storage.getPresignedPreviewUrl(
        file.fileKey,
        file.contentType,
      ),
    };
  }

  async remove(id: string, memberId: string) {
    const { file, bill } = await this.getFile(id);
    await this.access.assertEditable(memberId, bill);
    await this.em.nativeDelete(CostBillFile, { id });
    await this.deleteObjects([file.fileKey]);
    return { id };
  }

  /** The caller has checked that the bill may be deleted. */
  async removeWithBill(billId: string) {
    const fileKeys = await this.em.transactional(async (tx) => {
      const files = await tx.find(CostBillFile, { billId });
      await tx.nativeDelete(CostBillFile, { billId });
      await tx.nativeDelete(CostBill, { id: billId });
      return files.map((file) => file.fileKey);
    });
    await this.deleteObjects(fileKeys);
  }

  private async getFile(id: string) {
    const file = await this.em.findOne(CostBillFile, { id }, { refresh: true });
    const bill = file && (await this.em.findOne(CostBill, { id: file.billId }));
    if (!bill) throw new NotFoundException(`File ${id} not found`);
    return { file, bill };
  }

  private async getVisibleFile(id: string, memberId: string) {
    const { file, bill } = await this.getFile(id);
    await this.access.assertVisible(memberId, bill);
    if (file.status !== 'completed') throw new NotFoundException(`File ${id} not found`);
    return file;
  }

  private async readUploaded(fileKey: string) {
    try {
      return await this.storage.getObjectMetadata(fileKey);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new BadRequestException('The uploaded object is not available yet');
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
