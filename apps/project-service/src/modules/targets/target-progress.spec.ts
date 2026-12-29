import { localClock, localDate } from './local-clock';
import { isOverdue, reachesTarget } from './target-progress';

describe('target progress', () => {
  it('is reached only by the entry that crosses the target', () => {
    expect(reachesTarget(90, 99, 100)).toBe(false);
    expect(reachesTarget(90, 100, 100)).toBe(true);
    expect(reachesTarget(90, 130, 100)).toBe(true);
    expect(reachesTarget(100, 110, 100)).toBe(false);
  });

  it('is overdue from the day after the due date', () => {
    const target = { targetValue: 100, achieved: 99, dueDate: '2026-12-31' };
    expect(isOverdue(target, '2026-12-31')).toBe(false);
    expect(isOverdue(target, '2027-01-01')).toBe(true);
    expect(isOverdue({ ...target, achieved: 100 }, '2027-01-01')).toBe(false);
    expect(isOverdue({ ...target, dueDate: null }, '2027-01-01')).toBe(false);
  });

  it('reads the clock in the time zone', () => {
    const date = new Date('2026-12-31T17:05:00Z');
    expect(localClock(date, 'Asia/Ho_Chi_Minh')).toBe('2027-01-01 00:05');
    expect(localClock(date, 'UTC')).toBe('2026-12-31 17:05');
    expect(localDate(date, 'America/New_York')).toBe('2026-12-31');
  });
});
