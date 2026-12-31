import { EntityRepositoryType } from '@mikro-orm/core';
import {
  Entity,
  Index,
  PrimaryKey,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { DocumentFolderRepository, TeamDocumentRepository } from './document.repository';

@Entity({ tableName: 'document_folders', repository: () => DocumentFolderRepository })
@Index({ properties: ['workspaceId', 'parentId'] })
@Index({ properties: ['projectId'] })
export class DocumentFolder {
  [EntityRepositoryType]?: DocumentFolderRepository;

  @PrimaryKey({ type: 'string' })
  id: string; // 'team-documents', 'design-tokens-v2', etc.

  @Property({ type: 'string' })
  name: string;

  @Property({ type: 'string', default: '📁' })
  icon: string;

  /** Set for the shared workspace drive only; null in the private drive of a project. */
  @Property({ type: 'string', nullable: true })
  workspaceId?: string;

  @Property({ type: 'string', nullable: true })
  projectId?: string;

  /** Null at the root of the workspace tree. */
  @Property({ type: 'string', nullable: true })
  parentId?: string | null;

  /** Legacy team scope, kept so the migration can be rolled back. */
  @Property({ type: 'string', nullable: true })
  teamId?: string;

  @Property({ type: 'string', nullable: true })
  creatorId?: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  @Property({ type: 'timestamp with time zone', nullable: true })
  deletedAt?: Date | null;

  constructor(partial?: Partial<DocumentFolder>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}

@Entity({ tableName: 'team_documents', repository: () => TeamDocumentRepository })
@Index({ properties: ['workspaceId', 'folderId'] })
@Index({ properties: ['projectId', 'folderId'] })
@Unique({ properties: ['projectId', 'purpose'] })
export class TeamDocument {
  [EntityRepositoryType]?: TeamDocumentRepository;

  @PrimaryKey({ type: 'string' })
  id: string; // 'doc-1', 'doc-2', etc.

  /** Set for the shared workspace drive only; null in the private drive of a project. */
  @Property({ type: 'string', nullable: true })
  workspaceId?: string;

  @Property({ type: 'string', nullable: true })
  projectId?: string;

  /** Null at the root of the workspace tree. */
  @Property({ type: 'string', nullable: true })
  folderId?: string | null;

  @Property({ type: 'string', default: 'page' })
  kind: 'page' | 'file' = 'page';

  /** Set on the one page of a project that has a tab of its own; null on every other row. */
  @Property({ type: 'string', nullable: true })
  purpose?: 'architecture' | null;

  @Property({ type: 'string' })
  name: string;

  @Property({ type: 'string', default: '📄' })
  icon: string;

  @Property({ type: 'string' })
  creatorId: string;

  @Property({ type: 'boolean', default: false })
  pinned: boolean;

  @Property({ type: 'text', nullable: true })
  content?: string;

  /** Bumped only when the page content changes, to detect concurrent edits. */
  @Property({ type: 'integer', default: 0 })
  contentVersion: number = 0;

  @Property({ type: 'string', nullable: true })
  fileKey?: string;

  @Property({ type: 'string', nullable: true })
  contentType?: string;

  @Property({ type: 'integer', nullable: true })
  fileSize?: number;

  @Property({ type: 'string', nullable: true })
  uploadStatus?: 'pending' | 'completed' | null;

  @Property({ type: 'timestamp with time zone', nullable: true })
  deletedAt?: Date | null;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<TeamDocument>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
