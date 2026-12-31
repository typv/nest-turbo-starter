import { parseISO } from 'date-fns';
import type {
   RecurringFrequency,
   RecurringTask,
   RecurringTaskDetails,
} from '@/services/recurring-tasks.service';

export const FREQUENCIES: RecurringFrequency[] = ['daily', 'monthly', 'yearly'];

/** Late work first, then open work, then what is done. */
function rank({ current, missed }: RecurringTask): number {
   if (current.overdue || missed.length > 0) return 0;
   return current.done ? 2 : 1;
}

export function groupByFrequency(tasks: RecurringTask[]) {
   return FREQUENCIES.map((frequency) => ({
      frequency,
      tasks: tasks
         .filter((task) => task.frequency === frequency)
         .sort((a, b) => rank(a) - rank(b) || a.current.dueDate.localeCompare(b.current.dueDate)),
   })).filter(({ tasks: ofFrequency }) => ofFrequency.length > 0);
}

const PERIOD_KINDS = ['year', 'month', 'day'] as const;

/** What a period covers, and its first day in the time zone of the browser for showing it. */
export function periodDate(period: string) {
   return { kind: PERIOD_KINDS[period.split('-').length - 1], date: parseISO(period) };
}

/** A leap year, so 29 February can be chosen for a yearly task. */
const LEAP_YEAR = 2028;

/** The last day that can be chosen; a monthly task uses the last day of shorter months. */
export function lastDueDay(frequency: RecurringFrequency, dueMonth: number): number {
   return frequency === 'yearly' ? new Date(LEAP_YEAR, dueMonth, 0).getDate() : 31;
}

export interface RecurringTaskForm {
   name: string;
   note: string;
   frequency: RecurringFrequency;
   dueMonth: number;
   dueDay: number;
}

export function toTaskDetails({
   name,
   note,
   frequency,
   dueMonth,
   dueDay,
}: RecurringTaskForm): RecurringTaskDetails {
   return {
      name: name.trim(),
      note: note.trim() || null,
      dueMonth: frequency === 'yearly' ? dueMonth : null,
      dueDay: frequency === 'daily' ? null : Math.min(dueDay, lastDueDay(frequency, dueMonth)),
   };
}
