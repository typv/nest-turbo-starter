import { EntityManager } from '@mikro-orm/core';
import { BadRequestException, Injectable } from '@nestjs/common';
import { cancelUnsentReminders } from './recurring-events';
import { loadPeriodStates, loadTimezone } from './recurring-period-states';
import {
  currentPeriod,
  isPeriodOf,
  shiftPeriod,
  upcomingPeriod,
} from './recurring-periods';
import { RecurringTasksAccess } from './recurring-tasks-access';
import { type RecurringTask, RecurringTaskCompletion } from '../../data-access';
import { localDate } from '../targets/local-clock';

const HISTORY_PAGE = 31;

/** In which periods a task was done, and by whom. */
@Injectable()
export class RecurringCompletionsService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: RecurringTasksAccess,
  ) {}

  /** Completing a period again keeps who did it first. */
  complete(id: string, period: string, memberId: string, now = new Date()) {
    return this.access.change(memberId, id, 'complete', async (tx, task) => {
      await this.assertOpen(tx, task, period, now);
      const done = await tx.findOne(RecurringTaskCompletion, { taskId: id, period });
      if (done) return { period };
      tx.persist(
        new RecurringTaskCompletion({
          taskId: id,
          period,
          completedBy: memberId,
          completedAt: now,
        }),
      );
      await cancelUnsentReminders(tx, task, now, 'task_done', period);
      return { period };
    });
  }

  reopen(id: string, period: string, memberId: string, now = new Date()) {
    return this.access.change(memberId, id, 'complete', async (tx, task) => {
      await this.assertOpen(tx, task, period, now);
      await tx.nativeDelete(RecurringTaskCompletion, { taskId: id, period });
      return { period };
    });
  }

  /** The current period and those before it, newest first. */
  async history(
    id: string,
    before: string | undefined,
    memberId: string,
    now = new Date(),
  ) {
    const task = await this.access.viewTask(memberId, id);
    if (before !== undefined && !isPeriodOf(task.frequency, before)) {
      throw new BadRequestException('before must be a period of this task');
    }
    const today = localDate(now, await loadTimezone(this.em, task.workspaceId));
    const current = currentPeriod(task, today);
    const newest = before && before <= current ? shiftPeriod(before, -1) : current;
    const periods = Array.from({ length: HISTORY_PAGE + 1 }, (_, index) =>
      shiftPeriod(newest, -index),
    ).filter((period) => period >= task.firstPeriod);
    const shown = periods.slice(0, HISTORY_PAGE);
    const stateOf = await loadPeriodStates(this.em, [task], shown, today);
    return {
      items: shown.map((period) => stateOf(task, period)),
      nextBefore: periods.length > HISTORY_PAGE ? shown.at(-1)! : null,
    };
  }

  private async assertOpen(
    tx: EntityManager,
    task: RecurringTask,
    period: string,
    now: Date,
  ) {
    if (!isPeriodOf(task.frequency, period)) {
      throw new BadRequestException('This is not a period of the task');
    }
    const today = localDate(now, await loadTimezone(tx, task.workspaceId));
    const latest = upcomingPeriod(task, today) ?? currentPeriod(task, today);
    if (period < task.firstPeriod || period > latest) {
      throw new BadRequestException('This period is not open');
    }
  }
}
