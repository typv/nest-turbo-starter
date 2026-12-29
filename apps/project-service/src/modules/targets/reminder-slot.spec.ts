import { latestDueSlot } from './reminder-slot';

const HANOI = 'Asia/Ho_Chi_Minh';
/** Hanoi is UTC+7 all year. */
const hanoi = (clock: string) => new Date(`${clock.replace(' ', 'T')}:00+07:00`);

describe('latestDueSlot', () => {
  it('returns only the latest of several passed times', () => {
    const times = ['09:00', '12:00', '17:30'];
    expect(latestDueSlot(times, hanoi('2026-12-29 17:29'), HANOI)).toBe(
      '2026-12-29 12:00',
    );
    expect(latestDueSlot(times, hanoi('2026-12-29 17:30'), HANOI)).toBe(
      '2026-12-29 17:30',
    );
  });

  it('does not depend on the order of the times', () => {
    expect(latestDueSlot(['17:30', '09:00'], hanoi('2026-12-29 18:00'), HANOI)).toBe(
      '2026-12-29 17:30',
    );
  });

  it('looks back across midnight, months and years', () => {
    expect(latestDueSlot(['23:59'], hanoi('2027-01-01 00:00'), HANOI)).toBe(
      '2026-12-31 23:59',
    );
  });

  it('follows the time zone', () => {
    const now = new Date('2026-12-29T03:00:00Z');
    expect(latestDueSlot(['09:00'], now, HANOI)).toBe('2026-12-29 09:00');
    expect(latestDueSlot(['09:00'], now, 'UTC')).toBe('2026-12-28 09:00');
  });

  it('never goes back when clocks are set back', () => {
    // New York repeats 01:00-01:59 on 2026-11-01.
    const zone = 'America/New_York';
    const first = latestDueSlot(['01:30'], new Date('2026-11-01T05:45:00Z'), zone);
    const repeated = latestDueSlot(['01:30'], new Date('2026-11-01T06:45:00Z'), zone);
    expect(first).toBe('2026-11-01 01:30');
    expect(repeated).toBe(first);
    const between = latestDueSlot(['01:30'], new Date('2026-11-01T06:10:00Z'), zone);
    expect(between! <= first!).toBe(true);
  });

  it('has nothing due without times', () => {
    expect(latestDueSlot([], hanoi('2026-12-29 12:00'), HANOI)).toBeNull();
  });
});
