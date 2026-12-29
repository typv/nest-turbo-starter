import type { Locale } from '../i18n/locale';
import type { Translator } from '../i18n/types';
import type {
   CostAmount,
   CostCurrency,
   CostItem,
   CostKind,
   CostMonth,
   ExchangeRate,
} from '../services/costs.service';
import { parseRate, rateAt } from './exchange-rates';

export type CostGroupBy = 'project' | 'item' | 'kind';

/** Filter value for costs that belong to no project. */
export const SHARED_COSTS = 'shared';

export const COST_KINDS: CostKind[] = ['monthly', 'one_time'];

const MAX_SERIES = 5;
const MAX_VND = 1_000_000_000_000;

/* ---------------------------------- Months --------------------------------- */

export function toMonth(date: Date) {
   return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** YYYY-MM-DD in the time zone of the reader. */
export function toDate(date: Date): string {
   return `${toMonth(date)}-${String(date.getDate()).padStart(2, '0')}`;
}

export function daysInMonth(month: string): number {
   const [year, index] = month.split('-').map(Number);
   return new Date(year, index, 0).getDate();
}

export function splitDate(date: string): { month: string; day: number } {
   return { month: date.slice(0, 7), day: Number(date.slice(8)) };
}

function dateIn(month: string, day: number) {
   return `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`;
}

/** Null when only the first month of the cost is known. */
export function startDate(item: CostItem): string | null {
   return item.startDay ? dateIn(item.startMonth, item.startDay) : null;
}

/** The last day in use, or null while the cost is still running. */
export function endDate(item: CostItem): string | null {
   return item.endMonth ? dateIn(item.endMonth, item.endDay || daysInMonth(item.endMonth)) : null;
}

/** The last `count` months, ending with the month of `now`. */
export function recentMonths(count: number, now = new Date()) {
   return Array.from({ length: count }, (_, index) =>
      toMonth(new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1))
   );
}

/** The report API serves at most this many months at once. */
export const MAX_PERIOD_MONTHS = 24;

/** Explains why a period cannot be shown, or returns null for a valid one. */
export function periodProblem(from: string, to: string): 'startAfterEnd' | 'tooManyMonths' | null {
   if (from > to) return 'startAfterEnd';
   const [fromYear, fromIndex] = from.split('-').map(Number);
   const [toYear, toIndex] = to.split('-').map(Number);
   return (toYear - fromYear) * 12 + toIndex - fromIndex >= MAX_PERIOD_MONTHS
      ? 'tooManyMonths'
      : null;
}

const INTL_LOCALE: Record<Locale, string> = { en: 'en-US', vi: 'vi-VN' };

/** Months and amounts as people of a locale write them. */
export function createCostFormatters(locale: Locale) {
   const intl = INTL_LOCALE[locale];
   const month = new Intl.DateTimeFormat(intl, { month: 'short', year: 'numeric' });
   const day = new Intl.DateTimeFormat(intl, { dateStyle: 'medium' });
   const monthName = new Intl.DateTimeFormat(intl, { month: 'long' });
   const vnd = new Intl.NumberFormat(intl, { style: 'currency', currency: 'VND' });
   const usd = new Intl.NumberFormat(intl, { style: 'currency', currency: 'USD' });
   const compact = new Intl.NumberFormat(intl, { maximumFractionDigits: 1 });
   const percent = new Intl.NumberFormat(intl, { style: 'percent', maximumFractionDigits: 1 });
   const [billion, million, thousand] = locale === 'vi' ? [' tỷ', ' tr', ' k'] : ['B', 'M', 'K'];

   const formatVnd = (value: number) => vnd.format(value);
   return {
      formatVnd,
      formatMonth(value: string) {
         const [year, index] = value.split('-').map(Number);
         if (locale === 'vi') return `${String(index).padStart(2, '0')}/${year}`;
         return month.format(new Date(year, index - 1));
      },
      formatDate(value: string) {
         if (locale === 'vi') return value.split('-').reverse().join('/');
         const [year, index, date] = value.split('-').map(Number);
         return day.format(new Date(year, index - 1, date));
      },
      formatMonthName: (index: number) => monthName.format(new Date(2000, index)),
      formatOriginal: ({ amount, currency }: CostAmount) =>
         currency === 'USD' ? usd.format(amount) : formatVnd(amount),
      formatCompactVnd(value: number) {
         const [divisor, unit] =
            value >= 1e9
               ? [1e9, billion]
               : value >= 1e6
                 ? [1e6, million]
                 : value >= 1e3
                   ? [1e3, thousand]
                   : [1, ''];
         return `${compact.format(value / divisor)}${unit}`;
      },
      formatPercent: (value: number) => percent.format(value),
   };
}

/** The rate of an amount in a month: its own, or the one of the workspace. */
export function exchangeRateOf(
   { exchangeRate }: CostAmount,
   month: string,
   rates: ExchangeRate[]
): number | null {
   return exchangeRate ?? rateAt(rates, month);
}

/** Matches the rounding of the server. */
export function toVnd(value: CostAmount, month: string, rates: ExchangeRate[]): number {
   return Math.round(value.amount * (exchangeRateOf(value, month, rates) ?? 0));
}

export interface AmountDraft {
   amount: string;
   currency: CostCurrency;
   exchangeRate: string;
   /** Uses the rates of the workspace instead of `exchangeRate`. */
   followsWorkspace: boolean;
}

/** Null until the draft can be saved. */
export function parseAmount(
   draft: AmountDraft,
   month: string,
   rates: ExchangeRate[]
): CostAmount | null {
   const isUsd = draft.currency === 'USD';
   if (!/^\d+(\.\d{1,2})?$/.test(draft.amount.trim())) return null;
   const followsWorkspace = isUsd && draft.followsWorkspace;
   const ownRate = isUsd ? parseRate(draft.exchangeRate) : 1;
   if (!followsWorkspace && ownRate === null) return null;
   const value = {
      amount: Number(draft.amount),
      currency: draft.currency,
      exchangeRate: followsWorkspace ? null : ownRate,
   };
   return toVnd(value, month, rates) <= MAX_VND ? value : null;
}

/* ---------------------------------- Prices --------------------------------- */

/** The price that applies in a month, or the first one when the cost starts later. */
export function priceInEffect(item: CostItem, month: string) {
   return item.prices.findLast((price) => price.month <= month) ?? item.prices[0];
}

export function nextPriceMonth(item: CostItem, month: string) {
   return item.prices.find((price) => price.month > month)?.month ?? null;
}

/* ---------------------------- Filters and groups --------------------------- */

export function projectLabel(project: CostItem['project'], t: Translator<'catalog'>) {
   if (!project) return t('cost.shared');
   return project.deleted ? t('cost.deletedProject', { name: project.name }) : project.name;
}

export interface CostFilters {
   projectId: string | null;
   kind: CostKind | null;
}

export function filterCosts(items: CostItem[], { projectId, kind }: CostFilters) {
   return items.filter(
      (item) =>
         (!projectId || (item.project?.id ?? SHARED_COSTS) === projectId) &&
         (!kind || item.kind === kind)
   );
}

export function projectOptions(items: CostItem[], t: Translator<'catalog'>) {
   const labels = new Map(
      items.map((item) => [item.project?.id ?? SHARED_COSTS, projectLabel(item.project, t)])
   );
   return [...labels]
      .map(([value, label]) => ({ value, label }))
      .toSorted(
         (a, b) =>
            Number(b.value === SHARED_COSTS) - Number(a.value === SHARED_COSTS) ||
            a.label.localeCompare(b.label, 'en')
      );
}

export interface CostGroup {
   key: string;
   label: string;
   byMonth: Map<string, number>;
   total: number;
   /** Months of the cost, when the group is a single one. */
   costMonths?: Map<string, CostMonth>;
}

function groupKeyOf(item: CostItem, groupBy: CostGroupBy) {
   if (groupBy === 'project') return item.project?.id ?? SHARED_COSTS;
   return groupBy === 'kind' ? item.kind : item.id;
}

/** Groups with a cost in the report, largest first. */
export function groupCosts(
   items: CostItem[],
   groupBy: CostGroupBy,
   t: Translator<'catalog'>
): CostGroup[] {
   const nameCounts = new Map<string, number>();
   for (const { name } of items) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
   const labelOf = (item: CostItem) => {
      if (groupBy === 'project') return projectLabel(item.project, t);
      if (groupBy === 'kind') return t(`costKind.${item.kind}`);
      return nameCounts.get(item.name)! > 1
         ? `${item.name} · ${projectLabel(item.project, t)}`
         : item.name;
   };

   const groups = new Map<string, CostGroup>();
   for (const item of items) {
      const key = groupKeyOf(item, groupBy);
      const group = groups.get(key) ?? {
         key,
         label: labelOf(item),
         byMonth: new Map(),
         total: 0,
         ...(groupBy === 'item' && {
            costMonths: new Map(item.monthly.map((entry) => [entry.month, entry])),
         }),
      };
      for (const { month, vnd } of item.monthly) {
         group.byMonth.set(month, (group.byMonth.get(month) ?? 0) + vnd);
         group.total += vnd;
      }
      groups.set(key, group);
   }
   return [...groups.values()]
      .filter((group) => group.total > 0)
      .toSorted((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'en'));
}

/* ---------------------------------- Chart ---------------------------------- */

export interface CostSeries {
   /** `slot-1` to `slot-5`, or `other`. */
   id: string;
   label: string;
   color: string;
   groupKeys: string[];
}

/**
 * The five largest visible groups, plus one series for the rest. Colours come
 * from the ranking before filtering, so a filter never recolours a group.
 * Series are stacked in slot order, the order in which the palette was checked
 * for colour-blind readers.
 */
export function chartSeries(
   allGroups: CostGroup[],
   visibleGroups: CostGroup[],
   t: Translator<'catalog'>
): CostSeries[] {
   const reserved = new Map(allGroups.slice(0, MAX_SERIES).map((group, i) => [group.key, i + 1]));
   const top = visibleGroups.slice(0, MAX_SERIES);
   const rest = visibleGroups.slice(MAX_SERIES);
   const taken = new Set(top.flatMap((group) => reserved.get(group.key) ?? []));
   const free = Array.from({ length: MAX_SERIES }, (_, i) => i + 1).filter((s) => !taken.has(s));

   const series = top
      .map((group) => ({ group, slot: reserved.get(group.key) ?? free.shift()! }))
      .toSorted((a, b) => a.slot - b.slot)
      .map(({ group, slot }) => ({
         id: `slot-${slot}`,
         label: group.label,
         color: `var(--series-${slot})`,
         groupKeys: [group.key],
      }));
   if (rest.length === 0) return series;
   return [
      ...series,
      {
         id: 'other',
         label: t('cost.other', { count: rest.length }),
         color: 'var(--series-other)',
         groupKeys: rest.map((group) => group.key),
      },
   ];
}

export interface CostChartRow {
   month: string;
   /** VND per series id. */
   values: Record<string, number>;
   /** Per series id, for a series that is a single cost. */
   costMonths: Record<string, CostMonth | undefined>;
   total: number;
}

export function chartRows(
   months: string[],
   groups: CostGroup[],
   series: CostSeries[]
): CostChartRow[] {
   const byKey = new Map(groups.map((group) => [group.key, group]));
   return months.map((month) => {
      const values = Object.fromEntries(
         series.map(({ id, groupKeys }) => [
            id,
            groupKeys.reduce((sum, key) => sum + (byKey.get(key)?.byMonth.get(month) ?? 0), 0),
         ])
      );
      const costMonths = Object.fromEntries(
         series.map(({ id, groupKeys: [key, ...others] }) => [
            id,
            others.length === 0 ? byKey.get(key)?.costMonths?.get(month) : undefined,
         ])
      );
      return { month, values, costMonths, total: monthTotal(groups, month) };
   });
}

export function monthTotal(groups: CostGroup[], month: string) {
   return groups.reduce((sum, group) => sum + (group.byMonth.get(month) ?? 0), 0);
}

/* --------------------------------- Summary --------------------------------- */

export function summarize(months: string[], items: CostItem[]) {
   const totals = months.map((month) =>
      items.reduce(
         (sum, item) => sum + (item.monthly.find((entry) => entry.month === month)?.vnd ?? 0),
         0
      )
   );
   const current = totals.at(-1) ?? 0;
   const previous = totals.at(-2) ?? 0;
   const firstWithCost = totals.findIndex((total) => total > 0);
   const counted = firstWithCost === -1 ? [] : totals.slice(firstWithCost);
   return {
      current,
      previous,
      change: current - previous,
      changeRatio: previous > 0 ? (current - previous) / previous : null,
      average: counted.length
         ? Math.round(counted.reduce((sum, total) => sum + total, 0) / counted.length)
         : 0,
   };
}
