import { EntityManager } from '@mikro-orm/core';
import { BadRequestException, Injectable } from '@nestjs/common';
import { v7 } from 'uuid';
import { CreateRecurringTaskDto, UpdateRecurringTaskDto } from './dto/recurring-task.dto';
import { cancelUnsentReminders } from './recurring-events';
import { loadPeriodStates, loadTimezone } from './recurring-period-states';
import {
  currentPeriod,
  firstPeriodFor,
  missedPeriods,
  type RecurringSchedule,
  scheduleProblem,
  upcomingPeriod,
} from './recurring-periods';
import { RecurringTasksAccess } from './recurring-tasks-access';
import { RecurringTask, RecurringTaskCompletion } from '../../data-access';
import { findReminderAudience } from '../integrations/reminder-support';
import { localClock, localDate } from '../targets/local-clock';

function assertSchedule(schedule: RecurringSchedule) {
  const problem = scheduleProblem(schedule);
  if (problem) throw new BadRequestException(problem);
}

@Injectable()
export class RecurringTasksService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: RecurringTasksAccess,
  ) {}

  async list(workspaceRef: string, memberId: string, now = new Date()) {
    const { workspace, canManage } = await this.access.view(memberId, workspaceRef);
    const workspaceId = workspace.id;
    const timezone = await loadTimezone(this.em, workspaceId);
    const today = localDate(now, timezone);
    const tasks = await this.em.find(
      RecurringTask,
      { workspaceId },
      { orderBy: { createdAt: 'asc', id: 'asc' } },
    );
    const rows = tasks.map((task) => ({
      task,
      current: currentPeriod(task, today),
      upcoming: upcomingPeriod(task, today),
      earlier: missedPeriods(task, today),
    }));
    const stateOf = await loadPeriodStates(
      this.em,
      tasks,
      rows.flatMap(({ current, upcoming, earlier }) => [
        current,
        ...(upcoming ? [upcoming] : []),
        ...earlier,
      ]),
      today,
    );
    const existing = canManage
      ? await findReminderAudience(this.em, workspaceId, tasks)
      : null;

    return {
      workspaceId,
      canManage,
      timezone,
      items: rows.map(({ task, current, upcoming, earlier }) => ({
        id: task.id,
        name: task.name,
        note: task.note ?? null,
        frequency: task.frequency,
        dueMonth: task.dueMonth ?? null,
        dueDay: task.dueDay ?? null,
        current: stateOf(task, current),
        upcoming: upcoming ? stateOf(task, upcoming) : null,
        missed: earlier
          .map((period) => stateOf(task, period))
          .filter((state) => !state.done),
        notifications: existing && {
          groupIds: task.groupIds.filter((id) => existing.groups.has(id)),
          remindersEnabled: task.remindersEnabled,
          times: task.times,
          mentionMemberIds: task.mentionMemberIds.filter((id) =>
            existing.members.has(id),
          ),
        },
      })),
    };
  }

  async create(dto: CreateRecurringTaskDto, memberId: string, now = new Date()) {
    assertSchedule(dto);
    const { workspace } = await this.access.manage(memberId, dto.workspaceId);
    const clock = localClock(now, await loadTimezone(this.em, workspace.id));
    const task = new RecurringTask({
      id: v7(),
      workspaceId: workspace.id,
      name: dto.name,
      note: dto.note || null,
      frequency: dto.frequency,
      dueMonth: dto.dueMonth ?? null,
      dueDay: dto.dueDay ?? null,
      firstPeriod: firstPeriodFor(dto, clock.slice(0, 10)),
      lastSlot: clock,
      creatorId: memberId,
    });
    await this.em.persist(task).flush();
    return { id: task.id };
  }

  update(id: string, dto: UpdateRecurringTaskDto, memberId: string) {
    return this.access.change(memberId, id, 'manage', async (_tx, task) => {
      if (dto.name !== undefined) task.name = dto.name;
      if (dto.note !== undefined) task.note = dto.note || null;
      if (dto.dueMonth !== undefined) task.dueMonth = dto.dueMonth;
      if (dto.dueDay !== undefined) task.dueDay = dto.dueDay;
      assertSchedule(task);
      return { id };
    });
  }

  /** Deletes a task together with its history. */
  remove(id: string, memberId: string, now = new Date()) {
    return this.access.change(memberId, id, 'manage', async (tx, task) => {
      await cancelUnsentReminders(tx, task, now, 'task_deleted');
      await tx.nativeDelete(RecurringTaskCompletion, { taskId: id });
      tx.remove(task);
      return { id };
    });
  }
}
