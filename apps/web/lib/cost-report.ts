import type { CostAmount, CostCurrency, CostItem, CostKind } from '../services/costs.service';

export type CostGroupBy = 'project' | 'item' | 'kind';

/** Filter value for costs that belong to no project. */
export const SHARED_COSTS = 'shared';
const SHARED_LABEL = 'Shared costs';

export const COST_KIND_LABELS: Record<CostKind, string> = {
   monthly: 'Monthly',
   one_time: 'One-time',
};

const MAX_SERIES = 5;
const MAX_VND = 1_000_000_000_000;

/* ---------------------------------- Months --------------------------------- */

export function toMonth(date: Date) {
   return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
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
export function periodProblem(from: string, to: string) {
   if (from > to) return 'The start month must not be after the end month.';
   const [fromYear, fromIndex] = from.split('-').map(Number);
   const [toYear, toIndex] = to.split('-').map(Number);
   return (toYear - fromYear) * 12 + toIndex - fromIndex >= MAX_PERIOD_MONTHS
      ? `Choose at most ${MAX_PERIOD_MONTHS} months.`
      : null;
}

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' });

export function formatMonth(month: string) {
   const [year, index] = month.split('-').map(Number);
   return monthFormat.format(new Date(year, index - 1));
}

/* ---------------------------------- Money ---------------------------------- */

const vndFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'VND' });
const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const compactFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export const formatVnd = (value: number) => vndFormat.format(value);

export function formatOriginal({ amount, currency }: CostAmount) {
   return currency === 'USD' ? usdFormat.format(amount) : formatVnd(amount);
}

export function formatCompactVnd(value: number) {
   const [divisor, unit] =
      value >= 1e9 ? [1e9, 'B'] : value >= 1e6 ? [1e6, 'M'] : value >= 1e3 ? [1e3, 'K'] : [1, ''];
   return `${compactFormat.format(value / divisor)}${unit}`;
}

/** Matches the rounding of the server. */
export const toVnd = ({ amount, exchangeRate }: CostAmount) => Math.round(amount * exchangeRate);

export interface AmountDraft {
   amount: string;
   currency: CostCurrency;
   exchangeRate: string;
}

/** Null until the draft can be saved. */
export function parseAmount(draft: AmountDraft): CostAmount | null {
   const isUsd = draft.currency === 'USD';
   if (!/^\d+(\.\d{1,2})?$/.test(draft.amount.trim())) return null;
   if (isUsd && !/^\d+(\.\d{1,4})?$/.test(draft.exchangeRate.trim())) return null;
   const value = {
      amount: Number(draft.amount),
      currency: draft.currency,
      exchangeRate: isUsd ? Number(draft.exchangeRate) : 1,
   };
   return value.exchangeRate > 0 && toVnd(value) <= MAX_VND ? value : null;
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

export function projectLabel(project: CostItem['project']) {
   if (!project) return SHARED_LABEL;
   return project.deleted ? `${project.name} (deleted)` : project.name;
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

export function projectOptions(items: CostItem[]) {
   const labels = new Map(
      items.map((item) => [item.project?.id ?? SHARED_COSTS, projectLabel(item.project)])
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
}

function groupKeyOf(item: CostItem, groupBy: CostGroupBy) {
   if (groupBy === 'project') return item.project?.id ?? SHARED_COSTS;
   return groupBy === 'kind' ? item.kind : item.id;
}

/** Groups with a cost in the report, largest first. */
export function groupCosts(items: CostItem[], groupBy: CostGroupBy): CostGroup[] {
   const nameCounts = new Map<string, number>();
   for (const { name } of items) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
   const labelOf = (item: CostItem) => {
      if (groupBy === 'project') return projectLabel(item.project);
      if (groupBy === 'kind') return COST_KIND_LABELS[item.kind];
      return nameCounts.get(item.name)! > 1
         ? `${item.name} · ${projectLabel(item.project)}`
         : item.name;
   };

   const groups = new Map<string, CostGroup>();
   for (const item of items) {
      const key = groupKeyOf(item, groupBy);
      const group = groups.get(key) ?? { key, label: labelOf(item), byMonth: new Map(), total: 0 };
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
export function chartSeries(allGroups: CostGroup[], visibleGroups: CostGroup[]): CostSeries[] {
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
         label: `Other (${rest.length})`,
         color: 'var(--series-other)',
         groupKeys: rest.map((group) => group.key),
      },
   ];
}

export interface CostChartRow {
   month: string;
   /** VND per series id. */
   values: Record<string, number>;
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
      return { month, values, total: monthTotal(groups, month) };
   });
}

export function monthTotal(groups: CostGroup[], month: string) {
   return groups.reduce((sum, group) => sum + (group.byMonth.get(month) ?? 0), 0);
}

/* --------------------------------- Summary --------------------------------- */

export function summarize(months: string[], items: CostItem[]) {
   const groups = groupCosts(items, 'kind');
   const totals = months.map((month) => monthTotal(groups, month));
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
