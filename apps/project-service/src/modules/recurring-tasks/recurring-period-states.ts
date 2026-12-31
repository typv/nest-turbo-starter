import { EntityManager } from '@mikro-orm/core';
import { dueDateOf } from './recurring-periods';
import {
  Member,
  type RecurringTask,
  RecurringTaskCompletion,
  TargetReminderSettings,
} from '../../data-access';
import { DEFAULT_TIMEZONE } from '../targets/local-clock';

export interface PeriodState {
  period: string;
  /** YYYY-MM-DD */
  dueDate: string;
  done: boolean;
  overdue: boolean;
  completedBy: { id: string; name: string } | null;
  completedAt: Date | null;
}

/** Recurring tasks share the time zone of the targets. */
export async function loadTimezone(em: EntityManager, workspaceId: string) {
  const settings = await em.findOne(TargetReminderSettings, { workspaceId });
  return settings?.timezone ?? DEFAULT_TIMEZONE;
}

/** Whether each task was done in the given periods. */
export async function loadPeriodStates(
  em: EntityManager,
  tasks: RecurringTask[],
  periods: string[],
  today: string,
) {
  const completions =
    tasks.length > 0
      ? await em.find(RecurringTaskCompletion, {
          taskId: { $in: tasks.map((task) => task.id) },
          period: { $in: [...new Set(periods)] },
        })
      : [];
  // Includes people who have left: the history says who did the work.
  const members = await em.find(Member, {
    id: { $in: [...new Set(completions.map((item) => item.completedBy))] },
  });
  const names = new Map(members.map((member) => [member.id, member.name]));
  const byKey = new Map(
    completions.map((item) => [`${item.taskId} ${item.period}`, item]),
  );

  return (task: RecurringTask, period: string): PeriodState => {
    const completion = byKey.get(`${task.id} ${period}`);
    const dueDate = dueDateOf(task, period);
    return {
      period,
      dueDate,
      done: Boolean(completion),
      overdue: !completion && dueDate < today,
      completedBy: completion
        ? { id: completion.completedBy, name: names.get(completion.completedBy) ?? '' }
        : null,
      completedAt: completion?.completedAt ?? null,
    };
  };
}
