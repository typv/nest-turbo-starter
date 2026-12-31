import { EntityManager } from '@mikro-orm/core';
import { Injectable } from '@nestjs/common';
import { v7 } from 'uuid';
import { DocumentsAccess } from './documents-access';
import { CreateArchitectureDto } from './dto/architecture.dto';
import { TeamDocument } from '../../data-access';

const PURPOSE = 'architecture' as const;

/** The one page of a project behind its Architecture tab; edited like any other page. */
@Injectable()
export class ArchitectureService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: DocumentsAccess,
  ) {}

  async find(memberId: string, projectId: string) {
    await this.access.resolveDrive(memberId, undefined, projectId);
    return { documentId: await this.findId(this.em, projectId) };
  }

  /** An existing page is returned as it is; its content is never replaced. */
  async create(memberId: string, { projectId, name, content }: CreateArchitectureDto) {
    const drive = await this.access.resolveDrive(memberId, undefined, projectId);
    return this.access.withTreeLock(drive, async (tx) => {
      const existing = await this.findId(tx, projectId);
      if (existing) return { documentId: existing, created: false };
      const id = v7();
      tx.persist(
        new TeamDocument({
          id,
          projectId,
          folderId: null,
          purpose: PURPOSE,
          name,
          icon: '🏗️',
          creatorId: memberId,
          pinned: false,
          content,
        }),
      );
      return { documentId: id, created: true };
    });
  }

  private async findId(em: EntityManager, projectId: string) {
    const page = await em.findOne(
      TeamDocument,
      { projectId, purpose: PURPOSE },
      { fields: ['id'] },
    );
    return page?.id ?? null;
  }
}
