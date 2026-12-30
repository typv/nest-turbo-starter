import { HOUR_MS, summarizeUptime } from './uptime';

const now = new Date('2027-01-31T10:30:00Z');
const hour = (hoursAgo: number, checks: number, failures: number) => ({
  hour: new Date(new Date('2027-01-31T10:00:00Z').getTime() - hoursAgo * HOUR_MS),
  checks,
  failures,
});

describe('summarizeUptime', () => {
  it('has no percentage without checks', () => {
    expect(summarizeUptime([], now)).toEqual({ day: null, week: null, month: null });
  });

  it('never rounds up to 100% when a check failed', () => {
    expect(summarizeUptime([hour(0, 43_200, 1)], now).month).toBe(99.99);
  });

  it('reads 0 and 100 at the extremes', () => {
    expect(summarizeUptime([hour(0, 60, 60)], now).day).toBe(0);
    expect(summarizeUptime([hour(0, 60, 0)], now).day).toBe(100);
  });

  it('counts each window up to its oldest hour', () => {
    const hours = [
      hour(23, 1, 0),
      hour(24, 1, 1),
      hour(167, 1, 1),
      hour(168, 1, 1),
      hour(719, 1, 1),
      hour(720, 1, 1),
    ];
    expect(summarizeUptime(hours, now)).toEqual({ day: 100, week: 33.33, month: 20 });
  });
});
