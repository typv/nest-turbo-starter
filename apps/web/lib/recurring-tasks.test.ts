import assert from 'node:assert/strict';
import test from 'node:test';
import type { RecurringPeriod, RecurringTask } from '@/services/recurring-tasks.service';
import { groupByFrequency, lastDueDay, periodDate, toTaskDetails } from './recurring-tasks';

const period = (changes: Partial<RecurringPeriod> = {}): RecurringPeriod => ({
   period: '2026-12',
   dueDate: '2026-12-25',
   done: false,
   overdue: false,
   completedBy: null,
   completedAt: null,
   ...changes,
});
const task = (id: string, changes: Partial<RecurringTask> = {}): RecurringTask => ({
   id,
   name: id,
   note: null,
   frequency: 'monthly',
   dueMonth: null,
   dueDay: 25,
   current: period(),
   upcoming: null,
   missed: [],
   notifications: null,
   ...changes,
});
const ids = (tasks: RecurringTask[]) =>
   groupByFrequency(tasks).map((group) => [group.frequency, group.tasks.map(({ id }) => id)]);

test('groups run from daily to yearly, without empty ones', () => {
   assert.deepEqual(
      ids([task('year', { frequency: 'yearly' }), task('day', { frequency: 'daily' })]),
      [
         ['daily', ['day']],
         ['yearly', ['year']],
      ]
   );
   assert.deepEqual(ids([]), []);
});

test('late work comes first, then what is due soonest, then what is done', () => {
   const tasks = [
      task('done', { current: period({ done: true, dueDate: '2026-12-01' }) }),
      task('later'),
      task('sooner', { current: period({ dueDate: '2026-12-20' }) }),
      task('overdue', { current: period({ overdue: true, dueDate: '2026-12-22' }) }),
      task('missed', { current: period({ done: true }), missed: [period({ period: '2026-11' })] }),
   ];
   const before = tasks.map(({ id }) => id);
   assert.deepEqual(ids(tasks), [['monthly', ['overdue', 'missed', 'sooner', 'later', 'done']]]);
   assert.deepEqual(
      tasks.map(({ id }) => id),
      before
   );
});

test('a period keeps its own day, month or year in every time zone', () => {
   const parts = (value: string) => {
      const { kind, date } = periodDate(value);
      return [kind, date.getFullYear(), date.getMonth() + 1, date.getDate()];
   };
   assert.deepEqual(parts('2026-12-31'), ['day', 2026, 12, 31]);
   assert.deepEqual(parts('2026-12'), ['month', 2026, 12, 1]);
   assert.deepEqual(parts('2026'), ['year', 2026, 1, 1]);
});

test('a yearly due date exists in some year', () => {
   assert.equal(lastDueDay('monthly', 2), 31);
   assert.equal(lastDueDay('yearly', 2), 29);
   assert.equal(lastDueDay('yearly', 4), 30);
});

test('only the due date that belongs to the frequency is saved', () => {
   const form = { name: ' VPS ', note: ' ', dueMonth: 2, dueDay: 31 };
   assert.deepEqual(toTaskDetails({ ...form, frequency: 'daily' }), {
      name: 'VPS',
      note: null,
      dueMonth: null,
      dueDay: null,
   });
   assert.deepEqual(toTaskDetails({ ...form, frequency: 'monthly' }), {
      name: 'VPS',
      note: null,
      dueMonth: null,
      dueDay: 31,
   });
   assert.deepEqual(toTaskDetails({ ...form, note: 'Card', frequency: 'yearly' }), {
      name: 'VPS',
      note: 'Card',
      dueMonth: 2,
      dueDay: 29,
   });
});
