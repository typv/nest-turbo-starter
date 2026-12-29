import { EntityManager } from '@mikro-orm/core';
import { Injectable } from '@nestjs/common';
import { breadcrumbs, isHidden } from './document-tree';
import { DocumentsAccess, driveKey } from './documents-access';
import { toFolderView, toItemView } from './documents-presenter';
import { COMPLETED_ONLY } from './documents.service';
import { foldText } from './fold-text';
import { TeamDocument } from '../../data-access';

const RESULT_LIMIT = 50;

@Injectable()
export class SearchService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: DocumentsAccess,
  ) {}

  /**
   * Matches names in memory because accent folding happens here; hidden and
   * trashed entries are dropped before the result limit applies.
   */
  async search(
    memberId: string,
    workspaceRef?: string,
    query?: string,
    projectId?: string,
  ) {
    const drive = await this.access.resolveDrive(memberId, workspaceRef, projectId);
    const needle = foldText((query ?? '').trim());
    if (!needle) return { folders: [], items: [] };
    const matches = (name: string) => foldText(name).includes(needle);

    const folders = await this.access.loadFolders(drive);
    const matchedFolders = [...folders.values()]
      .filter((folder) => !isHidden(folder.id, folders) && matches(folder.name))
      .slice(0, RESULT_LIMIT);
    const documents = await this.em.find(
      TeamDocument,
      { ...driveKey(drive), deletedAt: null, ...COMPLETED_ONLY },
      { orderBy: { updatedAt: 'desc' }, exclude: ['content'] },
    );
    const matchedDocuments = documents
      .filter(
        (document) => !isHidden(document.folderId, folders) && matches(document.name),
      )
      .slice(0, RESULT_LIMIT - matchedFolders.length);
    const creators = await this.access.creators(drive, [
      ...matchedFolders.map((folder) => folder.creatorId),
      ...matchedDocuments.map((document) => document.creatorId),
    ]);

    return {
      folders: matchedFolders.map((folder) => ({
        ...toFolderView(folder, creators),
        path: breadcrumbs(folder.parentId, folders),
      })),
      items: matchedDocuments.map((document) => ({
        ...toItemView(document as TeamDocument, creators),
        path: breadcrumbs(document.folderId, folders),
      })),
    };
  }
}
