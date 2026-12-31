import {
  currentPeriod,
  dueDateOf,
  firstPeriodFor,
  isPeriodOf,
  missedPeriods,
  periodOf,
  type RecurringSchedule,
  remindedPeriod,
  scheduleProblem,
  shiftPeriod,
  upcomingPeriod,
} from './recurring-periods';

const daily: RecurringSchedule = { frequency: 'daily' };
const monthly = (dueDay: number): RecurringSchedule => ({ frequency: 'monthly', dueDay });
const yearly = (dueMonth: number, dueDay: number): RecurringSchedule => ({
  frequency: 'yearly',
  dueMonth,
  dueDay,
});

describe('recurring periods', () => {
  it('names the period of a day', () => {
    expect(periodOf('daily', '2026-12-31')).toBe('2026-12-31');
    expect(periodOf('monthly', '2026-12-31')).toBe('2026-12');
    expect(periodOf('yearly', '2026-12-31')).toBe('2026');
  });

  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-03-01', -1, '2028-02-29'],
    ['2026-12', 1, '2027-01'],
    ['2026-01', -1, '2025-12'],
    ['2026', -1, '2025'],
  ])('moves %s by %i to %s', (period, amount, expected) => {
    expect(shiftPeriod(period, amount)).toBe(expected);
  });

  it.each([
    [daily, '2026-12-31', '2026-12-31'],
    [monthly(25), '2026-12', '2026-12-25'],
    [monthly(31), '2026-02', '2026-02-28'],
    [monthly(31), '2028-02', '2028-02-29'],
    [monthly(31), '2026-04', '2026-04-30'],
    [yearly(2, 29), '2026', '2026-02-28'],
    [yearly(2, 29), '2028', '2028-02-29'],
  ])('is due on the last day of a shorter month: %j %s', (schedule, period, due) => {
    expect(dueDateOf(schedule, period)).toBe(due);
  });

  it('starts with the next period once this one is past due', () => {
    expect(firstPeriodFor(monthly(25), '2026-12-25')).toBe('2026-12');
    expect(firstPeriodFor(monthly(25), '2026-12-26')).toBe('2027-01');
    expect(firstPeriodFor(yearly(3, 1), '2026-12-31')).toBe('2027');
    expect(firstPeriodFor(daily, '2026-12-31')).toBe('2026-12-31');
  });

  it.each([
    // today, current, upcoming, missed, reminded
    ['2026-12-20', '2026-12', null, [], null],
    ['2026-12-21', '2026-12', null, [], null],
    ['2026-12-22', '2026-12', null, [], '2026-12'],
    ['2026-12-28', '2026-12', null, [], '2026-12'],
    ['2027-01-02', '2027-01', null, ['2026-12'], '2026-12'],
    ['2027-01-21', '2027-01', null, ['2026-12'], '2026-12'],
    ['2027-01-22', '2027-01', null, ['2026-12'], '2027-01'],
  ])(
    'follows a monthly task due on the 25th on %s',
    (today, current, next, missed, due) => {
      const task = { ...monthly(25), firstPeriod: '2026-12' };
      expect(currentPeriod(task, today)).toBe(current);
      expect(upcomingPeriod(task, today)).toBe(next);
      expect(missedPeriods(task, today)).toEqual(missed);
      expect(remindedPeriod(task, today)).toBe(due);
    },
  );

  it('opens the next month early when it is due on the 1st', () => {
    const task = { ...monthly(1), firstPeriod: '2026-11' };
    expect(upcomingPeriod(task, '2026-12-28')).toBeNull();
    expect(upcomingPeriod(task, '2026-12-29')).toBe('2027-01');
    expect(remindedPeriod(task, '2026-12-28')).toBe('2026-12');
    expect(remindedPeriod(task, '2026-12-29')).toBe('2027-01');
  });

  it('reminds of a yearly task from the year before when it is due in early January', () => {
    const task = { ...yearly(1, 2), firstPeriod: '2027' };
    expect(remindedPeriod(task, '2026-12-29')).toBeNull();
    expect(remindedPeriod(task, '2026-12-30')).toBe('2027');
    // The first period is already the current one, so it is not shown twice.
    expect(currentPeriod(task, '2026-12-30')).toBe('2027');
    expect(upcomingPeriod(task, '2026-12-30')).toBeNull();
  });

  it('reminds of a daily task on its own day only', () => {
    const task = { ...daily, firstPeriod: '2026-12-30' };
    expect(remindedPeriod(task, '2026-12-31')).toBe('2026-12-31');
    expect(remindedPeriod(task, '2026-12-29')).toBeNull();
    expect(upcomingPeriod(task, '2026-12-31')).toBeNull();
    expect(missedPeriods(task, '2027-01-01')).toEqual(['2026-12-31', '2026-12-30']);
  });

  it('looks back a limited number of periods', () => {
    expect(
      missedPeriods({ ...daily, firstPeriod: '2020-01-01' }, '2026-12-31'),
    ).toHaveLength(31);
    expect(
      missedPeriods({ ...monthly(1), firstPeriod: '2020-01' }, '2026-12-31'),
    ).toHaveLength(12);
    expect(
      missedPeriods({ ...yearly(1, 1), firstPeriod: '2000' }, '2026-12-31'),
    ).toHaveLength(5);
  });

  it('accepts only real periods of the frequency', () => {
    expect(isPeriodOf('daily', '2028-02-29')).toBe(true);
    expect(isPeriodOf('daily', '2026-02-29')).toBe(false);
    expect(isPeriodOf('daily', '2026-12')).toBe(false);
    expect(isPeriodOf('monthly', '2026-12')).toBe(true);
    expect(isPeriodOf('monthly', '2026-13')).toBe(false);
    expect(isPeriodOf('monthly', '2026-12-01')).toBe(false);
    expect(isPeriodOf('yearly', '2026')).toBe(true);
    expect(isPeriodOf('yearly', '0000')).toBe(false);
    expect(isPeriodOf('yearly', "2026'")).toBe(false);
  });

  it.each([
    [daily, false],
    [{ frequency: 'daily', dueDay: 1 }, true],
    [monthly(31), false],
    [{ frequency: 'monthly' }, true],
    [{ frequency: 'monthly', dueDay: 1, dueMonth: 1 }, true],
    [yearly(2, 29), false],
    [yearly(2, 30), true],
    [yearly(4, 31), true],
    [{ frequency: 'yearly', dueDay: 1 }, true],
  ] as [RecurringSchedule, boolean][])('checks the schedule %j', (schedule, isWrong) => {
    expect(scheduleProblem(schedule) !== null).toBe(isWrong);
  });
});
