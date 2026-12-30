import { nextMonth, previousMonth } from './months';

/** VND for one USD from `month` (YYYY-MM) until the next rate. */
export interface MonthRate {
  month: string;
  rate: number;
}

export type RateScope = 'month' | 'onward';

function sortRates(rates: MonthRate[]): MonthRate[] {
  return rates.toSorted((a, b) => a.month.localeCompare(b.month));
}

export function toVnd(amount: number, exchangeRate: number): number {
  return Math.round(amount * exchangeRate);
}

/** Months before the first rate use the first one. */
export function rateAt(rates: MonthRate[], month: string): number | undefined {
  const sorted = sortRates(rates);
  return (sorted.findLast((entry) => entry.month <= month) ?? sorted[0])?.rate;
}

/**
 * Returns the rates after a change. `month` keeps the months on both sides as
 * they are, which needs a rate of their own where none is set.
 */
export function changeRate(
  rates: MonthRate[],
  month: string,
  rate: number,
  scope: RateScope,
): MonthRate[] {
  const others = rates.filter((entry) => entry.month !== month);
  const previous = rateAt(rates, month);
  const changed = [...others, { month, rate }];
  if (scope === 'onward' || previous === undefined) return sortRates(changed);

  const before = previousMonth(month);
  const after = nextMonth(month);
  return sortRates([
    ...changed,
    ...(others.some((entry) => entry.month < month)
      ? []
      : [{ month: before, rate: previous }]),
    ...(others.some((entry) => entry.month === after)
      ? []
      : [{ month: after, rate: previous }]),
  ]);
}
