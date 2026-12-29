import {
  type CostPriceValue,
  type CostTimeline,
  daysInMonth,
  lastMonthOfDeletedProject,
  monthlyAmounts,
  monthsBetween,
  moveStart,
  reprice,
  toVnd,
} from './cost-timeline';
import { nextMonth } from './months';

const vnd = (month: string, amount: number): CostPriceValue => ({
  month,
  amount,
  currency: 'VND',
  exchangeRate: 1,
});
const monthly = (prices: CostPriceValue[], endMonth: string | null = null) => ({
  kind: 'monthly' as const,
  billing: 'prepaid' as const,
  prices,
  startDay: null,
  endMonth,
  endDay: null,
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
    expect(toVnd(12.34, 26_000)).toBe(320_840);
    expect(toVnd(99.6, 1)).toBe(100);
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
      { month: '2026-03', vnd: 5, priceMonth: '2025-01', paidDay: null, usedDays: null },
    ]);
  });

  it('counts a one-time cost in its own month only', () => {
    const cost = {
      ...monthly([vnd('2026-02', 900)]),
      kind: 'one_time' as const,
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

describe('monthlyAmounts with days', () => {
  const server = (changes: Partial<CostTimeline>): CostTimeline => ({
    ...monthly([vnd('2026-12', 186_000)], '2027-03'),
    startDay: 15,
    endDay: 10,
    ...changes,
  });

  it('counts a prepaid cost in full in every month with a payment', () => {
    expect(amounts(server({}), '2026-11', '2027-04')).toEqual({
      '2026-12': 186_000,
      '2027-01': 186_000,
      '2027-02': 186_000,
    });
    expect(amounts(server({ endDay: 15 }), '2027-03', '2027-03')).toEqual({
      '2027-03': 186_000,
    });
  });

  it('counts an on-demand cost for the days in use, both ends included', () => {
    const cost = server({ billing: 'on_demand' });
    expect(amounts(cost, '2026-11', '2027-04')).toEqual({
      '2026-12': 102_000,
      '2027-01': 186_000,
      '2027-02': 186_000,
      '2027-03': 60_000,
    });
    expect(monthlyAmounts(cost, ['2027-03'])[0]).toMatchObject({
      paidDay: null,
      usedDays: 10,
    });
  });

  it('counts an on-demand cost that starts and ends in the same month', () => {
    const cost = server({ billing: 'on_demand', endMonth: '2026-12', endDay: 15 });
    expect(amounts(cost, '2026-12', '2027-01')).toEqual({ '2026-12': 6_000 });
  });

  it('counts the whole month when an on-demand cost has no days', () => {
    const cost = server({ billing: 'on_demand', startDay: null, endDay: null });
    expect(amounts(cost, '2026-12', '2027-03')).toEqual({
      '2026-12': 186_000,
      '2027-01': 186_000,
      '2027-02': 186_000,
      '2027-03': 186_000,
    });
  });

  it('converts before it rounds the used part of a USD price', () => {
    const price = { month: '2027-03', amount: 40, currency: 'USD' as const };
    const cost = server({
      billing: 'on_demand',
      prices: [{ ...price, exchangeRate: 26_000 }],
      startDay: 1,
    });
    expect(amounts(cost, '2027-03', '2027-03')).toEqual({ '2027-03': 335_484 });
  });

  it('pays on the last day of a month without the payment day', () => {
    const cost = server({ startDay: 31, endMonth: '2027-02', endDay: 28 });
    expect(monthlyAmounts(cost, ['2027-02'])).toEqual([
      {
        month: '2027-02',
        vnd: 186_000,
        priceMonth: '2026-12',
        paidDay: 28,
        usedDays: null,
      },
    ]);
    expect(daysInMonth('2028-02')).toBe(29);
  });
});

describe('monthlyAmounts with workspace rates', () => {
  const rates = [
    { month: '2026-12', rate: 26_000 },
    { month: '2027-02', rate: 26_500 },
  ];
  const usd = (month: string, exchangeRate: number | null): CostPriceValue => ({
    month,
    amount: 40,
    currency: 'USD',
    exchangeRate,
  });
  const inVnd = (cost: CostTimeline, from: string, to: string) =>
    monthlyAmounts(cost, monthsBetween(from, to), null, rates).map((row) => row.vnd);

  it('uses the rate of each month', () => {
    expect(inVnd(monthly([usd('2026-12', null)]), '2026-12', '2027-03')).toEqual([
      1_040_000, 1_040_000, 1_060_000, 1_060_000,
    ]);
  });

  it('uses the first rate for the months before it', () => {
    expect(inVnd(monthly([usd('2026-10', null)]), '2026-10', '2026-12')).toEqual([
      1_040_000, 1_040_000, 1_040_000,
    ]);
  });

  it('leaves a price with its own rate alone', () => {
    const cost = monthly([usd('2026-12', 27_000), usd('2027-03', null)]);
    expect(inVnd(cost, '2027-01', '2027-03')).toEqual([1_080_000, 1_080_000, 1_060_000]);
  });

  it('counts the days in use at the rate of the month', () => {
    const cost = {
      ...monthly([usd('2026-12', null)], '2027-03'),
      billing: 'on_demand' as const,
      startDay: 15,
      endDay: 10,
    };
    expect(inVnd(cost, '2026-12', '2027-03')).toEqual([
      570_323, 1_040_000, 1_060_000, 341_935,
    ]);
  });

  it('converts a one-time cost at the rate of its month', () => {
    const cost = { ...monthly([usd('2027-02', null)]), kind: 'one_time' as const };
    expect(inVnd(cost, '2026-12', '2027-03')).toEqual([1_060_000]);
  });
});

describe('moveStart', () => {
  const prices = [vnd('2026-03', 1), vnd('2026-06', 2)];

  it('moves the first price and keeps the later ones', () => {
    expect(moveStart(prices, '2026-05')).toEqual([vnd('2026-05', 1), vnd('2026-06', 2)]);
  });

  it('refuses to move past the next price', () => {
    expect(() => moveStart(prices, '2026-06')).toThrow(/price changes in 2026-06/);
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
      ...monthly([vnd('2026-01', 9)]),
      kind: 'one_time' as const,
    };
    expect(reprice(once, '2026-04', next, 'month')).toEqual([vnd('2026-04', 250)]);
  });
});
