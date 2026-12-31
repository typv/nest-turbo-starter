import { BadRequestException, Injectable } from '@nestjs/common';
import { loadTimezone } from './recurring-period-states';
import { RecurringTasksAccess } from './recurring-tasks-access';
import { findReminderAudience } from '../integrations/reminder-support';
import { TargetNotificationsDto } from '../targets/dto/target-notifications.dto';
import { localClock } from '../targets/local-clock';

/** Which groups a task reminds, when, and whom it tags. */
@Injectable()
export class RecurringNotificationsService {
  constructor(private readonly access: RecurringTasksAccess) {}

  async save(
    id: string,
    dto: TargetNotificationsDto,
    memberId: string,
    now = new Date(),
  ) {
    if (dto.remindersEnabled && dto.times.length === 0) {
      throw new BadRequestException('Add at least one time');
    }
    if (dto.remindersEnabled && dto.groupIds.length === 0) {
      throw new BadRequestException('Choose at least one group');
    }
    const { workspaceId } = await this.access.viewTask(memberId, id);
    return this.access.change(
      memberId,
      id,
      'manage',
      async (tx, task) => {
        const existing = await findReminderAudience(tx, workspaceId, [dto]);
        if (!dto.groupIds.every((groupId) => existing.groups.has(groupId))) {
          throw new BadRequestException(
            'Choose groups that are linked to this workspace',
          );
        }
        if (!dto.mentionMemberIds.every((member) => existing.members.has(member))) {
          throw new BadRequestException('Choose members of this workspace');
        }
        const saved = {
          groupIds: dto.groupIds,
          remindersEnabled: dto.remindersEnabled,
          times: [...dto.times].sort(),
          mentionMemberIds: dto.mentionMemberIds,
        };
        const isSameSchedule =
          task.remindersEnabled === saved.remindersEnabled &&
          task.times.join() === saved.times.join();
        // Times that have already passed today start tomorrow.
        const lastSlot = isSameSchedule
          ? task.lastSlot
          : localClock(now, await loadTimezone(tx, workspaceId));
        tx.assign(task, { ...saved, lastSlot });
        return saved;
      },
      workspaceId,
    );
  }
}
