import { EntityManager } from '@mikro-orm/core';
import { BadRequestException, Injectable } from '@nestjs/common';
import { SaveTargetRemindersDto } from './dto/target.dto';
import { DEFAULT_TIMEZONE, localClock } from './local-clock';
import { TargetsAccess } from './targets-access';
import { TargetReminderSettings } from '../../data-access';

@Injectable()
export class TargetReminderSettingsService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: TargetsAccess,
  ) {}

  async get(workspaceRef: string, memberId: string) {
    const { workspace } = await this.access.manage(memberId, workspaceRef);
    const settings = await this.em.findOne(TargetReminderSettings, {
      workspaceId: workspace.id,
    });
    return {
      enabled: settings?.enabled ?? false,
      timezone: settings?.timezone ?? DEFAULT_TIMEZONE,
      times: settings?.times ?? ['09:00'],
    };
  }

  async save(workspaceRef: string, dto: SaveTargetRemindersDto, memberId: string) {
    const { workspace } = await this.access.manage(memberId, workspaceRef);
    if (dto.enabled && dto.times.length === 0) {
      throw new BadRequestException('Choose at least one reminder time');
    }
    const now = new Date();
    const saved = {
      enabled: dto.enabled,
      timezone: dto.timezone,
      times: [...dto.times].sort(),
    };
    await this.em.upsert(TargetReminderSettings, {
      ...saved,
      workspaceId: workspace.id,
      // Times that have already passed today start tomorrow.
      lastSlot: localClock(now, dto.timezone),
      updatedBy: memberId,
      updatedAt: now,
    });
    return saved;
  }
}
