import { EntityManager, LockMode } from '@mikro-orm/core';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v7 } from 'uuid';
import { DocumentsService } from './documents.service';
import { MAX_SCENE_LENGTH, UpdateDrawingDto } from './dto/drawing.dto';
import { DocumentDrawing, type DrawingScene } from '../../data-access';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Keeps what the drawing needs and nothing about the person who drew it. */
export function cleanScene(input: Record<string, unknown>): DrawingScene {
  const { elements, appState } = input;
  if (!Array.isArray(elements) || !elements.every(isObject)) {
    throw new BadRequestException('A drawing needs a list of elements');
  }
  if (elements.some((element) => element.type === 'image')) {
    throw new BadRequestException('Drawings cannot contain images');
  }
  const background = isObject(appState) ? appState.viewBackgroundColor : undefined;
  const scene: DrawingScene = {
    elements,
    appState: typeof background === 'string' ? { viewBackgroundColor: background } : {},
  };
  if (JSON.stringify(scene).length > MAX_SCENE_LENGTH) {
    throw new BadRequestException('This drawing is too large to save');
  }
  return scene;
}

@Injectable()
export class DrawingsService {
  constructor(
    private readonly em: EntityManager,
    private readonly documents: DocumentsService,
  ) {}

  async findOne(documentId: string, id: string, memberId: string) {
    await this.assertPage(documentId, memberId);
    const drawing = await this.em.findOne(
      DocumentDrawing,
      { id, documentId },
      { refresh: true },
    );
    if (!drawing) throw new NotFoundException(`Drawing ${id} not found`);
    return toView(drawing);
  }

  async create(documentId: string, scene: Record<string, unknown>, memberId: string) {
    const cleaned = cleanScene(scene);
    await this.assertPage(documentId, memberId);
    const drawing = new DocumentDrawing({
      id: v7(),
      documentId,
      scene: cleaned,
      updatedBy: memberId,
    });
    this.em.persist(drawing);
    await this.em.flush();
    return toView(drawing);
  }

  async update(documentId: string, id: string, dto: UpdateDrawingDto, memberId: string) {
    const scene = cleanScene(dto.scene);
    await this.assertPage(documentId, memberId);
    return this.em.transactional(async (tx) => {
      const drawing = await tx.findOne(
        DocumentDrawing,
        { id, documentId },
        { refresh: true, lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!drawing) throw new NotFoundException(`Drawing ${id} not found`);
      if (drawing.version !== dto.baseVersion) {
        throw new ConflictException('This drawing was changed by someone else');
      }
      drawing.scene = scene;
      drawing.version += 1;
      drawing.updatedBy = memberId;
      return toView(drawing);
    });
  }

  /** Whoever can open the page can open and change its drawings. */
  private async assertPage(documentId: string, memberId: string) {
    const { document } = await this.documents.getLive(documentId, memberId);
    if (document.kind !== 'page') {
      throw new NotFoundException(`Document ${documentId} not found`);
    }
  }
}

function toView({ id, version, scene }: DocumentDrawing) {
  return { id, version, scene };
}
