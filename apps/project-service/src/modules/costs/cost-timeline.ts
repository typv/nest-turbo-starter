import { BadRequestException } from '@nestjs/common';
import { type MonthRate, rateAt } from './exchange-rates';
import { nextMonth } from './months';
import type { CostBilling, CostCurrency, CostKind } from '../../data-access';
import { calendarDateInTimeZone } from '../cycles/cycle-settings';

/** Calendar used to decide the month in which a project was deleted. */
const COST_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export interface CostAmount {
  amount: number;
  currency: CostCurrency;
  /** VND for one unit of `currency`: 1 for VND, null to follow the workspace. */
  exchangeRate: number | null;
}

/** An amount that applies from `month` (YYYY-MM) until the next price. */
export interface CostPriceValue extends CostAmount {
  month: string;
}

export interface CostTimeline {
  kind: CostKind;
  billing: CostBilling;
  prices: CostPriceValue[];
  /** Null when only the first month is known. */
  startDay: number | null;
  endMonth: string | null;
  /** Null when the cost runs through the whole last month. */
  endDay: number | null;
}

export interface MonthlyAmount {
  month: string;
  vnd: number;
  priceMonth: string;
  /** Day of the payment, when it is known. */
  paidDay: number | null;
  /** Days in use of an on-demand cost. */
  usedDays: number | null;
}

export type PriceScope = 'month' | 'onward';

export function monthsBetween(from: string, to: string) {
  const months: string[] = [];
  for (let month = from; month <= to; month = nextMonth(month)) months.push(month);
  return months;
}

export function daysInMonth(month: string): number {
  const [year, index] = month.split('-').map(Number);
  return new Date(Date.UTC(year, index, 0)).getUTCDate();
}

/** A day such as the 31st falls on the last day of a shorter month. */
export function dayInMonth(day: number, month: string): number {
  return Math.min(day, daysInMonth(month));
}

export function sortPrices(prices: CostPriceValue[]) {
  return prices.toSorted((a, b) => a.month.localeCompare(b.month));
}

/** Rounded per cost and month, so any grouping of the results adds up exactly. */
export function toVnd(amount: number, exchangeRate: number): number {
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

function amountInMonth(
  cost: CostTimeline,
  price: CostPriceValue,
  month: string,
  rates: MonthRate[],
): MonthlyAmount | null {
  const { kind, billing, startDay, endMonth, endDay } = cost;
  const total = daysInMonth(month);
  const lastDay = month === endMonth ? (endDay ?? total) : total;
  const row = { month, priceMonth: price.month };
  const exchangeRate = price.exchangeRate ?? rateAt(rates, month);
  if (exchangeRate === undefined) throw new Error(`No exchange rate for ${month}`);

  if (kind === 'monthly' && billing === 'on_demand') {
    const isFirstMonth = month === sortPrices(cost.prices)[0].month;
    const firstDay = isFirstMonth ? dayInMonth(startDay ?? 1, month) : 1;
    const usedDays = lastDay - firstDay + 1;
    const vnd = Math.round((price.amount * exchangeRate * usedDays) / total);
    return { ...row, vnd, paidDay: null, usedDays };
  }
  const paidDay = startDay === null ? null : dayInMonth(startDay, month);
  if (paidDay !== null && paidDay > lastDay) return null;
  return { ...row, vnd: toVnd(price.amount, exchangeRate), paidDay, usedDays: null };
}

/** Months without a cost are left out. Nothing counts after `cutoff`. */
export function monthlyAmounts(
  cost: CostTimeline,
  months: string[],
  cutoff?: string | null,
  rates: MonthRate[] = [],
): MonthlyAmount[] {
  return months.flatMap((month) => {
    const price = cutoff && month > cutoff ? undefined : priceAt(cost, month);
    return (price && amountInMonth(cost, price, month, rates)) ?? [];
  });
}

/** Moves the first price, and with it the start of the cost, to another month. */
export function moveStart(prices: CostPriceValue[], month: string): CostPriceValue[] {
  const [first, ...later] = sortPrices(prices);
  if (later.length > 0 && month >= later[0].month) {
    throw new BadRequestException(
      `The price changes in ${later[0].month}, so the cost must start before that month`,
    );
  }
  return [{ ...first, month }, ...later];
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
