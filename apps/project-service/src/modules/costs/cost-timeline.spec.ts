import {
  type CostPriceValue,
  lastMonthOfDeletedProject,
  monthlyAmounts,
  monthsBetween,
  nextMonth,
  reprice,
  toVnd,
} from './cost-timeline';

const vnd = (month: string, amount: number): CostPriceValue => ({
  month,
  amount,
  currency: 'VND',
  exchangeRate: 1,
});
const monthly = (prices: CostPriceValue[], endMonth: string | null = null) => ({
  kind: 'monthly' as const,
  prices,
  endMonth,
});
const amounts = (
  cost: Parameters<typeof monthlyAmounts>[0],
  from: string,
  to: string,
  cutoff?: string | null,
) =>
  Object.fromEntries(
    monthlyAmounts(cost, monthsBetween(from, to), cutoff).map((row) => [
      row.month,
      row.vnd,
    ]),
  );

describe('months', () => {
  it('crosses a year boundary', () => {
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(monthsBetween('2026-11', '2027-02')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
  });
});

describe('toVnd', () => {
  it('converts with the stored rate and rounds to whole dong', () => {
    expect(
      toVnd({ ...vnd('2026-01', 12.34), currency: 'USD', exchangeRate: 26_000 }),
    ).toBe(320_840);
    expect(toVnd(vnd('2026-01', 99.6))).toBe(100);
  });
});

describe('monthlyAmounts', () => {
  it('starts at the first price, follows price changes and stops at the end month', () => {
    const cost = monthly([vnd('2026-06', 250), vnd('2026-02', 200)], '2026-07');
    expect(amounts(cost, '2026-01', '2026-08')).toEqual({
      '2026-02': 200,
      '2026-03': 200,
      '2026-04': 200,
      '2026-05': 200,
      '2026-06': 250,
      '2026-07': 250,
    });
  });

  it('reports which price is in effect when the price predates the range', () => {
    expect(monthlyAmounts(monthly([vnd('2025-01', 5)]), ['2026-03'])).toEqual([
      { month: '2026-03', vnd: 5, priceMonth: '2025-01' },
    ]);
  });

  it('counts a one-time cost in its own month only', () => {
    const cost = {
      kind: 'one_time' as const,
      prices: [vnd('2026-02', 900)],
      endMonth: null,
    };
    expect(amounts(cost, '2026-01', '2026-04')).toEqual({ '2026-02': 900 });
  });

  it('stops after the cutoff of a deleted project', () => {
    const cost = monthly([vnd('2026-01', 10)]);
    expect(amounts(cost, '2026-01', '2026-04', '2026-02')).toEqual({
      '2026-01': 10,
      '2026-02': 10,
    });
  });
});

describe('lastMonthOfDeletedProject', () => {
  it('uses the Vietnamese calendar', () => {
    expect(lastMonthOfDeletedProject(new Date('2026-01-31T18:00:00Z'))).toBe('2026-02');
  });
});

describe('reprice', () => {
  const cost = monthly([vnd('2026-01', 200)]);
  const next = { amount: 250, currency: 'VND' as const, exchangeRate: 1 };

  it('changes every following month with "onward" and leaves history alone', () => {
    const prices = reprice(cost, '2026-06', next, 'onward');
    expect(prices).toEqual([vnd('2026-01', 200), vnd('2026-06', 250)]);
    expect(cost.prices).toEqual([vnd('2026-01', 200)]);
  });

  it('keeps later prices with "onward"', () => {
    const changed = monthly([vnd('2026-01', 200), vnd('2026-06', 300)]);
    expect(reprice(changed, '2026-03', next, 'onward')).toEqual([
      vnd('2026-01', 200),
      vnd('2026-03', 250),
      vnd('2026-06', 300),
    ]);
  });

  it('returns to the previous price after a single month', () => {
    expect(reprice(cost, '2026-06', next, 'month')).toEqual([
      vnd('2026-01', 200),
      vnd('2026-06', 250),
      vnd('2026-07', 200),
    ]);
  });

  it('returns to the replaced price when the first month is edited alone', () => {
    expect(reprice(cost, '2026-01', next, 'month')).toEqual([
      vnd('2026-01', 250),
      vnd('2026-02', 200),
    ]);
  });

  it('adds nothing after the last month or before an existing price', () => {
    expect(reprice({ ...cost, endMonth: '2026-06' }, '2026-06', next, 'month')).toEqual([
      vnd('2026-01', 200),
      vnd('2026-06', 250),
    ]);
    const changed = monthly([vnd('2026-01', 200), vnd('2026-07', 300)]);
    expect(reprice(changed, '2026-06', next, 'month')).toEqual([
      vnd('2026-01', 200),
      vnd('2026-06', 250),
      vnd('2026-07', 300),
    ]);
  });

  it('refuses a single month before the cost starts', () => {
    expect(() => reprice(cost, '2025-12', next, 'month')).toThrow(/starts in 2026-01/);
  });

  it('refuses a month after the cost ended', () => {
    expect(() =>
      reprice({ ...cost, endMonth: '2026-03' }, '2026-04', next, 'onward'),
    ).toThrow(/ended in 2026-03/);
  });

  it('moves a one-time cost instead of adding a second price', () => {
    const once = {
      kind: 'one_time' as const,
      prices: [vnd('2026-01', 9)],
      endMonth: null,
    };
    expect(reprice(once, '2026-04', next, 'month')).toEqual([vnd('2026-04', 250)]);
  });
});
