import { EntityManager, LockMode } from '@mikro-orm/core';
import { Injectable, NotFoundException } from '@nestjs/common';
import { v7 } from 'uuid';
import { CreateTargetDto, ListTargetsQueryDto, UpdateTargetDto } from './dto/target.dto';
import { DEFAULT_TIMEZONE, localDate } from './local-clock';
import { isOverdue } from './target-progress';
import { loadTargetTotals } from './target-totals';
import { TargetsAccess } from './targets-access';
import { Target, TargetReminderSettings } from '../../data-access';

@Injectable()
export class TargetsService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: TargetsAccess,
  ) {}

  async list(query: ListTargetsQueryDto, memberId: string) {
    const { workspace, canManage } = await this.access.view(memberId, query.workspaceId);
    const isArchived = query.archived === 'true';
    const [targets, settings] = await Promise.all([
      this.em.find(
        Target,
        {
          workspaceId: workspace.id,
          archivedAt: isArchived ? { $ne: null } : null,
        },
        {
          orderBy: isArchived
            ? { archivedAt: 'desc', id: 'desc' }
            : { createdAt: 'asc', id: 'asc' },
        },
      ),
      this.em.findOne(TargetReminderSettings, { workspaceId: workspace.id }),
    ]);
    const totals = await loadTargetTotals(
      this.em,
      targets.map((target) => target.id),
    );
    const today = localDate(new Date(), settings?.timezone ?? DEFAULT_TIMEZONE);

    return {
      workspaceId: workspace.id,
      canManage,
      items: targets.map((target) => {
        const { achieved, entryCount } = totals.get(target.id)!;
        const targetValue = Number(target.targetValue);
        const dueDate = target.dueDate ?? null;
        return {
          id: target.id,
          label: target.label,
          unit: target.unit,
          targetValue,
          achieved,
          entryCount,
          dueDate,
          overdue:
            !target.archivedAt && isOverdue({ targetValue, achieved, dueDate }, today),
          archivedAt: target.archivedAt ?? null,
          createdAt: target.createdAt,
        };
      }),
    };
  }

  async create(dto: CreateTargetDto, memberId: string) {
    const { workspace } = await this.access.manage(memberId, dto.workspaceId);
    const target = new Target({
      id: v7(),
      workspaceId: workspace.id,
      label: dto.label,
      unit: dto.unit,
      targetValue: String(dto.targetValue),
      dueDate: dto.dueDate ?? null,
      creatorId: memberId,
    });
    await this.em.persist(target).flush();
    return { id: target.id };
  }

  update(id: string, dto: UpdateTargetDto, memberId: string) {
    return this.em.transactional(async (tx) => {
      const target = await tx.findOne(
        Target,
        { id },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      const notFound = `Target ${id} not found`;
      if (!target) throw new NotFoundException(notFound);
      await this.access.manage(memberId, target.workspaceId, notFound);

      if (dto.label !== undefined) target.label = dto.label;
      if (dto.unit !== undefined) target.unit = dto.unit;
      if (dto.targetValue !== undefined) target.targetValue = String(dto.targetValue);
      if (dto.dueDate !== undefined) target.dueDate = dto.dueDate;
      if (dto.archived !== undefined) {
        target.archivedAt = dto.archived ? (target.archivedAt ?? new Date()) : null;
      }
      return { id };
    });
  }
}
