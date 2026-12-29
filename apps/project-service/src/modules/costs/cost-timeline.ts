import { BadRequestException } from '@nestjs/common';
import type { CostCurrency, CostKind } from '../../data-access';
import { calendarDateInTimeZone } from '../cycles/cycle-settings';

/** Calendar used to decide the month in which a project was deleted. */
const COST_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export interface CostAmount {
  amount: number;
  currency: CostCurrency;
  /** VND for one unit of `currency`; always 1 for VND. */
  exchangeRate: number;
}

/** An amount that applies from `month` (YYYY-MM) until the next price. */
export interface CostPriceValue extends CostAmount {
  month: string;
}

export interface CostTimeline {
  kind: CostKind;
  prices: CostPriceValue[];
  endMonth: string | null;
}

export type PriceScope = 'month' | 'onward';

export function nextMonth(month: string) {
  const [year, index] = month.split('-').map(Number);
  return index === 12
    ? `${String(year + 1).padStart(4, '0')}-01`
    : `${month.slice(0, 5)}${String(index + 1).padStart(2, '0')}`;
}

export function monthsBetween(from: string, to: string) {
  const months: string[] = [];
  for (let month = from; month <= to; month = nextMonth(month)) months.push(month);
  return months;
}

export function sortPrices(prices: CostPriceValue[]) {
  return prices.toSorted((a, b) => a.month.localeCompare(b.month));
}

/** Rounded per cost and month, so any grouping of the results adds up exactly. */
export function toVnd({ amount, exchangeRate }: CostAmount) {
  return Math.round(amount * exchangeRate);
}

export function lastMonthOfDeletedProject(deletedAt: Date) {
  return calendarDateInTimeZone(deletedAt, COST_TIME_ZONE).toISOString().slice(0, 7);
}

function priceAt({ kind, prices, endMonth }: CostTimeline, month: string) {
  if (kind === 'one_time') return prices.find((price) => price.month === month);
  if (endMonth && month > endMonth) return undefined;
  return sortPrices(prices).findLast((price) => price.month <= month);
}

/** Months without a cost are left out. Nothing counts after `cutoff`. */
export function monthlyAmounts(
  cost: CostTimeline,
  months: string[],
  cutoff?: string | null,
) {
  return months.flatMap((month) => {
    const price = cutoff && month > cutoff ? undefined : priceAt(cost, month);
    return price ? [{ month, vnd: toVnd(price), priceMonth: price.month }] : [];
  });
}

/**
 * Returns the prices after a change. `month` restores the previous price in the
 * following month, because a price otherwise lasts until the next one.
 */
export function reprice(
  cost: CostTimeline,
  month: string,
  amount: CostAmount,
  scope: PriceScope,
): CostPriceValue[] {
  const changed = { ...amount, month };
  if (cost.kind === 'one_time') return [changed];
  if (cost.endMonth && month > cost.endMonth) {
    throw new BadRequestException(`This cost ended in ${cost.endMonth}`);
  }

  const others = cost.prices.filter((price) => price.month !== month);
  if (scope === 'onward') return sortPrices([...others, changed]);

  const previous = priceAt(cost, month);
  if (!previous) {
    throw new BadRequestException(
      `This cost starts in ${sortPrices(cost.prices)[0].month}; change the price onward to start it earlier`,
    );
  }
  const following = nextMonth(month);
  const needsRestore =
    month !== cost.endMonth && !others.some((price) => price.month === following);
  return sortPrices([
    ...others,
    changed,
    ...(needsRestore ? [{ ...previous, month: following }] : []),
  ]);
}
