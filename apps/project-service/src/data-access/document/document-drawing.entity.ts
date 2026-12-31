import { Entity, Index, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';

export interface DrawingScene {
  elements: Record<string, unknown>[];
  appState: { viewBackgroundColor?: string };
}

/** An Excalidraw drawing. The text of its page holds only the id. */
@Entity({ tableName: 'document_drawings' })
@Index({ properties: ['documentId'] })
export class DocumentDrawing {
  @PrimaryKey({ type: 'string' })
  id: string;

  @Property({ type: 'string' })
  documentId: string;

  @Property({ type: 'jsonb' })
  scene: DrawingScene;

  /** Bumped on every save, to detect concurrent edits. */
  @Property({ type: 'integer', default: 0 })
  version: number = 0;

  @Property({ type: 'string' })
  updatedBy: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<DocumentDrawing>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
