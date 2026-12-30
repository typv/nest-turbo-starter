import { EntityManager, LockMode } from '@mikro-orm/core';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  TargetNotificationsDto,
  TargetTimezoneDto,
} from './dto/target-notifications.dto';
import { DEFAULT_TIMEZONE, localClock } from './local-clock';
import { TargetsAccess } from './targets-access';
import {
  IntegrationSubscription,
  Target,
  TargetNotificationConfig,
  TargetReminderSettings,
  Workspace,
  WorkspaceMember,
} from '../../data-access';

type References = Pick<TargetNotificationConfig, 'groupIds' | 'mentionMemberIds'>;

/** Which groups follow each target, and when they are reminded of it. */
@Injectable()
export class TargetNotificationsService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: TargetsAccess,
  ) {}

  /** Targets that were never configured are left out. */
  async list(workspaceRef: string, memberId: string) {
    const { workspace } = await this.access.manage(memberId, workspaceRef);
    const configs = await this.em.find(
      TargetNotificationConfig,
      { workspaceId: workspace.id },
      { orderBy: { targetId: 'asc' } },
    );
    const existing = await this.findExisting(this.em, workspace.id, configs);
    return {
      timezone: await this.timezone(this.em, workspace.id),
      items: configs.map((config) => ({
        ...this.toResponse(config),
        groupIds: config.groupIds.filter((id) => existing.groups.has(id)),
        mentionMemberIds: config.mentionMemberIds.filter((id) =>
          existing.members.has(id),
        ),
      })),
    };
  }

  save(targetId: string, dto: TargetNotificationsDto, memberId: string) {
    return this.em.transactional(async (tx) => {
      const notFound = `Target ${targetId} not found`;
      const target = await tx.findOne(Target, { id: targetId });
      if (!target) throw new NotFoundException(notFound);
      const { workspaceId } = target;
      await this.access.manage(memberId, workspaceId, notFound);
      await this.validate(tx, workspaceId, dto);

      await this.lockWorkspace(tx, workspaceId);
      // Locked as well, so sending and saving a reminder never overlap.
      const saved = await tx.findOne(
        TargetNotificationConfig,
        { targetId },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      const values = {
        groupIds: dto.groupIds,
        remindersEnabled: dto.remindersEnabled,
        times: [...dto.times].sort(),
        mentionMemberIds: dto.mentionMemberIds,
        updatedBy: memberId,
      };
      if (
        saved &&
        saved.remindersEnabled === values.remindersEnabled &&
        saved.times.join() === values.times.join()
      ) {
        return this.toResponse(tx.assign(saved, values));
      }
      // Times that have already passed today start tomorrow.
      const lastSlot = localClock(new Date(), await this.timezone(tx, workspaceId));
      if (saved) return this.toResponse(tx.assign(saved, { ...values, lastSlot }));
      const config = new TargetNotificationConfig({
        ...values,
        targetId,
        workspaceId,
        lastSlot,
      });
      tx.persist(config);
      return this.toResponse(config);
    });
  }

  async setTimezone(
    workspaceRef: string,
    { timezone }: TargetTimezoneDto,
    memberId: string,
  ) {
    const { workspace } = await this.access.manage(memberId, workspaceRef);
    const workspaceId = workspace.id;
    await this.em.transactional(async (tx) => {
      await this.lockWorkspace(tx, workspaceId);
      const now = new Date();
      await tx.upsert(TargetReminderSettings, {
        workspaceId,
        timezone,
        updatedBy: memberId,
        updatedAt: now,
      });
      // Waits for reminders that are being sent, then moves them to the new clock.
      await tx.nativeUpdate(
        TargetNotificationConfig,
        { workspaceId },
        { lastSlot: localClock(now, timezone) },
      );
    });
    return { timezone };
  }

  /** Keeps saved times on the clock of the current time zone. */
  private async lockWorkspace(tx: EntityManager, id: string) {
    await tx.findOneOrFail(
      Workspace,
      { id },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
  }

  private async timezone(em: EntityManager, workspaceId: string) {
    const settings = await em.findOne(TargetReminderSettings, { workspaceId });
    return settings?.timezone ?? DEFAULT_TIMEZONE;
  }

  private async validate(
    tx: EntityManager,
    workspaceId: string,
    dto: TargetNotificationsDto,
  ) {
    if (dto.remindersEnabled && dto.times.length === 0) {
      throw new BadRequestException('Add at least one time');
    }
    const existing = await this.findExisting(tx, workspaceId, [dto]);
    if (!dto.groupIds.every((id) => existing.groups.has(id))) {
      throw new BadRequestException('Choose groups that are linked to this workspace');
    }
    if (!dto.mentionMemberIds.every((id) => existing.members.has(id))) {
      throw new BadRequestException('Choose members of this workspace');
    }
  }

  /** Which of the referenced groups and members the workspace has. */
  private async findExisting(
    em: EntityManager,
    workspaceId: string,
    references: References[],
  ) {
    const all = (key: keyof References) => ({
      $in: [...new Set(references.flatMap((item) => item[key]))],
    });
    const groups = await em.find(IntegrationSubscription, {
      id: all('groupIds'),
      workspaceId,
      scopeType: 'workspace',
      scopeId: workspaceId,
    });
    const members = await em.find(WorkspaceMember, {
      memberId: all('mentionMemberIds'),
      workspaceId,
    });
    return {
      groups: new Set(groups.map((group) => group.id)),
      members: new Set(members.map((member) => member.memberId)),
    };
  }

  private toResponse(config: TargetNotificationConfig) {
    return {
      targetId: config.targetId,
      groupIds: config.groupIds,
      remindersEnabled: config.remindersEnabled,
      times: config.times,
      mentionMemberIds: config.mentionMemberIds,
    };
  }
}
