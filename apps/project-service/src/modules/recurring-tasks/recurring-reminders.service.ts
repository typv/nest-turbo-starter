import { EntityManager, LockMode } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { cancelUnsentReminders } from './recurring-events';
import { loadTimezone } from './recurring-period-states';
import { dueDateOf, remindedPeriod } from './recurring-periods';
import {
  type RecurringReminderEventPayload,
  RecurringTask,
  RecurringTaskCompletion,
  TargetReminderSettings,
  Workspace,
} from '../../data-access';
import { RECURRING_REMINDER_EVENT_TYPE } from '../integrations/integration-event-catalog';
import {
  findActiveGroups,
  queueEvent,
} from '../integrations/integration-event-publisher';
import { loadLarkMentions } from '../integrations/reminder-support';
import { DEFAULT_TIMEZONE, localDate } from '../targets/local-clock';
import { latestDueSlot } from '../targets/reminder-slot';

function dueSlot(task: RecurringTask, timezone: string, now: Date) {
  const slot = latestDueSlot(task.times, now, timezone);
  return slot !== null && slot > task.lastSlot ? slot : null;
}

/** Queues one message per task that is not done and whose reminder time has passed. */
@Injectable()
export class RecurringRemindersService {
  private readonly logger = new Logger(RecurringRemindersService.name);

  constructor(private readonly em: EntityManager) {}

  async dispatchDue(now: Date): Promise<void> {
    const enabled = await this.em.find(
      RecurringTask,
      { remindersEnabled: true },
      { orderBy: { id: 'asc' }, disableIdentityMap: true },
    );
    const settings = await this.em.find(
      TargetReminderSettings,
      { workspaceId: { $in: [...new Set(enabled.map((task) => task.workspaceId))] } },
      { disableIdentityMap: true },
    );
    const timezones = new Map(settings.map((item) => [item.workspaceId, item.timezone]));
    const due = enabled.filter(
      (task) =>
        dueSlot(task, timezones.get(task.workspaceId) ?? DEFAULT_TIMEZONE, now) !== null,
    );
    for (const { id } of due) {
      try {
        // oxlint-disable-next-line no-await-in-loop -- one short transaction per task
        await this.em.transactional((tx) => this.remind(tx, id, now), { clear: true });
      } catch (error) {
        // One task must not hold back the others; this one is retried next time.
        const detail = error instanceof Error ? error.stack : String(error);
        this.logger.error(`Reminder of recurring task ${id} failed`, detail);
      }
    }
  }

  private async remind(tx: EntityManager, id: string, now: Date) {
    // It may have changed, or another instance may have sent this slot.
    const task = await tx.findOne(
      RecurringTask,
      { id, remindersEnabled: true },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
    if (!task) return;
    const { workspaceId } = task;
    // Changing the time zone also resets the slot, so it is only safe to read once the
    // lock is held.
    const timezone = await loadTimezone(tx, workspaceId);
    const slot = dueSlot(task, timezone, now);
    if (!slot) return;
    task.lastSlot = slot;

    // The day of the slot, not of the check: 23:59 is handled when the next day has begun.
    const period = remindedPeriod(task, slot.slice(0, 10));
    if (!period) return;
    if (await tx.findOne(RecurringTaskCompletion, { taskId: id, period })) return;
    // Deleted workspaces are left out by the entity's default filter.
    const workspace = await tx.findOne(Workspace, { id: workspaceId });
    if (!workspace) return;
    const recipients = await findActiveGroups(tx, workspaceId, task.groupIds);
    if (recipients.length === 0) return;

    // While a group is unreachable, only the newest reminder is worth keeping.
    await cancelUnsentReminders(tx, task, now, 'superseded');
    const dueDate = dueDateOf(task, period);
    const payload: RecurringReminderEventPayload = {
      taskId: id,
      period,
      workspaceName: workspace.name,
      name: task.name,
      dueDate,
      overdue: dueDate < localDate(now, timezone),
      mentions: await loadLarkMentions(tx, workspaceId, task.mentionMemberIds),
      path: `/${workspace.slug ?? workspace.id}/recurring-tasks`,
    };
    queueEvent(
      tx,
      {
        workspaceId,
        scopeType: 'workspace',
        scopeId: workspaceId,
        eventType: RECURRING_REMINDER_EVENT_TYPE,
        actorId: 'system',
        payload,
      },
      recipients,
    );
  }
}
