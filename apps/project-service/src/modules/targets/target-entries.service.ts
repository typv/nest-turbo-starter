import { EntityManager, LockMode } from '@mikro-orm/core';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateTargetEntryDto } from './dto/target.dto';
import { publishTargetEntry } from './target-events';
import { loadTargetTotals } from './target-totals';
import { TargetsAccess } from './targets-access';
import { Member, Target, TargetEntry, type Workspace } from '../../data-access';

const HISTORY_LIMIT = 100;
/** Accepts entries from a client whose clock runs slightly ahead. */
const CLOCK_TOLERANCE_MS = 60_000;

@Injectable()
export class TargetEntriesService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: TargetsAccess,
  ) {}

  /** The latest entries, newest first. */
  async list(targetId: string, memberId: string) {
    const notFound = `Target ${targetId} not found`;
    const target = await this.em.findOne(Target, { id: targetId });
    if (!target) throw new NotFoundException(notFound);
    await this.access.view(memberId, target.workspaceId, notFound);

    const entries = await this.em.find(
      TargetEntry,
      { targetId },
      {
        orderBy: { occurredAt: 'desc', createdAt: 'desc', id: 'desc' },
        limit: HISTORY_LIMIT,
      },
    );
    const actors = await this.em.find(Member, {
      id: { $in: [...new Set(entries.map((entry) => entry.actorId))] },
    });
    const names = new Map(actors.map((actor) => [actor.id, actor.name]));
    return {
      items: entries.map((entry) => ({
        id: entry.id,
        amount: Number(entry.amount),
        reason: entry.reason,
        occurredAt: entry.occurredAt,
        createdAt: entry.createdAt,
        actorName: names.get(entry.actorId) ?? null,
      })),
    };
  }

  async record(targetId: string, dto: CreateTargetEntryDto, memberId: string) {
    const occurredAt = new Date(dto.occurredAt);
    if (occurredAt.getTime() > Date.now() + CLOCK_TOLERANCE_MS) {
      throw new BadRequestException('occurredAt cannot be in the future');
    }
    return this.change(targetId, memberId, async (tx, target, workspace) => {
      const existing = await tx.findOne(TargetEntry, { id: dto.id });
      if (existing) {
        const isSame =
          existing.targetId === targetId &&
          Number(existing.amount) === dto.amount &&
          existing.reason === dto.reason &&
          existing.occurredAt.getTime() === occurredAt.getTime();
        if (isSame) return { id: existing.id };
        throw new ConflictException('This entry was already saved with other details');
      }
      this.assertRunning(target);

      const totals = await loadTargetTotals(tx, [targetId]);
      const before = totals.get(targetId)!.achieved;
      const entry = new TargetEntry({
        id: dto.id,
        targetId,
        amount: String(dto.amount),
        reason: dto.reason,
        occurredAt,
        actorId: memberId,
      });
      tx.persist(entry);
      await publishTargetEntry(tx, { workspace, target, entry, before });
      return { id: entry.id };
    });
  }

  remove(targetId: string, entryId: string, memberId: string) {
    return this.change(targetId, memberId, async (tx, target) => {
      const entry = await tx.findOne(TargetEntry, { id: entryId, targetId });
      if (!entry) throw new NotFoundException(`Entry ${entryId} not found`);
      this.assertRunning(target);
      tx.remove(entry);
      return { id: entryId };
    });
  }

  /** Locks the target, so entries saved at the same time see each other's total. */
  private change<T>(
    targetId: string,
    memberId: string,
    apply: (tx: EntityManager, target: Target, workspace: Workspace) => Promise<T>,
  ): Promise<T> {
    return this.em.transactional(async (tx) => {
      const target = await tx.findOne(
        Target,
        { id: targetId },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      const notFound = `Target ${targetId} not found`;
      if (!target) throw new NotFoundException(notFound);
      const { workspace } = await this.access.manage(
        memberId,
        target.workspaceId,
        notFound,
      );
      return apply(tx, target, workspace);
    });
  }

  private assertRunning(target: Target) {
    if (target.archivedAt) {
      throw new BadRequestException('Restore this target before changing its entries');
    }
  }
}
