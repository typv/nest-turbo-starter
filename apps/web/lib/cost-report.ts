import type { Locale } from '../i18n/locale';
import type { Translator } from '../i18n/types';
import type { CostAmount, CostBill, CostCurrency, ExchangeRate } from '../services/costs.service';
import { parseRate, previousMonth, rateAt } from './exchange-rates';

export type CostGroupBy = 'project' | 'item';

/** Filter value for bills that belong to no project. */
export const SHARED_COSTS = 'shared';

const MAX_SERIES = 12;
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
   const monthName = new Intl.DateTimeFormat(intl, { month: 'long' });
   const shortMonthName = new Intl.DateTimeFormat(intl, { month: 'short' });
   const vnd = new Intl.NumberFormat(intl, { style: 'currency', currency: 'VND' });
   const usd = new Intl.NumberFormat(intl, { style: 'currency', currency: 'USD' });
   const compact = new Intl.NumberFormat(intl, { maximumFractionDigits: 1 });
   const percent = new Intl.NumberFormat(intl, { style: 'percent', maximumFractionDigits: 1 });
   // The spaces do not break, so chart labels stay on one line.
   const [billion, million, thousand] =
      locale === 'vi' ? ['\u00a0tỷ', '\u00a0tr', '\u00a0k'] : ['B', 'M', 'K'];

   const formatVnd = (value: number) => vnd.format(value);
   return {
      formatVnd,
      formatChange: (value: number) =>
         `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatVnd(Math.abs(value))}`,
      formatMonth(value: string) {
         const [year, index] = value.split('-').map(Number);
         if (locale === 'vi') return `${String(index).padStart(2, '0')}/${year}`;
         return month.format(new Date(year, index - 1));
      },
      formatMonthName: (index: number) => monthName.format(new Date(2000, index)),
      formatShortMonthName: (index: number) =>
         locale === 'vi' ? `T${index + 1}` : shortMonthName.format(new Date(2000, index)),
      formatOriginal: ({ amount, currency }: CostAmount) =>
         currency === 'USD' ? usd.format(amount) : formatVnd(amount),
      formatCompactVnd(value: number) {
         const size = Math.abs(value);
         const [divisor, unit] =
            size >= 1e9
               ? [1e9, billion]
               : size >= 1e6
                 ? [1e6, million]
                 : size >= 1e3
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

/* ---------------------------- Filters and groups --------------------------- */

export function projectLabel(project: CostBill['project'], t: Translator<'catalog'>) {
   if (!project) return t('cost.shared');
   return project.deleted ? t('cost.deletedProject', { name: project.name }) : project.name;
}

/** Undefined for shared costs and deleted projects, which have no page. */
export const openableProjectId = ({ project }: Pick<CostBill, 'project'>) =>
   project && !project.deleted ? project.id : undefined;

const ownerOf = (bill: CostBill) => bill.project?.id ?? SHARED_COSTS;

/** Names are typed anew every month, so "vps " and "VPS" are the same cost. */
const nameKeyOf = (bill: CostBill) => bill.name.trim().toLowerCase();

export function filterBills(bills: CostBill[], projectId: string | null) {
   return projectId ? bills.filter((bill) => ownerOf(bill) === projectId) : bills;
}

export function projectOptions(bills: CostBill[], t: Translator<'catalog'>) {
   const labels = new Map(bills.map((bill) => [ownerOf(bill), projectLabel(bill.project, t)]));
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
   /** The project to open, when grouped by project. */
   projectId?: string;
   byMonth: Map<string, number>;
   total: number;
}

/** Groups with an amount in the period, largest first. */
export function groupCosts(
   bills: CostBill[],
   groupBy: CostGroupBy,
   t: Translator<'catalog'>
): CostGroup[] {
   const ownersOfName = new Map<string, Set<string>>();
   for (const bill of bills) {
      const owners = ownersOfName.get(nameKeyOf(bill)) ?? new Set();
      ownersOfName.set(nameKeyOf(bill), owners.add(ownerOf(bill)));
   }
   const labelOf = (bill: CostBill) => {
      if (groupBy === 'project') return projectLabel(bill.project, t);
      return ownersOfName.get(nameKeyOf(bill))!.size > 1
         ? `${bill.name} · ${projectLabel(bill.project, t)}`
         : bill.name;
   };

   const groups = new Map<string, CostGroup>();
   for (const bill of bills) {
      const key = groupBy === 'project' ? ownerOf(bill) : `${ownerOf(bill)}:${nameKeyOf(bill)}`;
      const group = groups.get(key) ?? {
         key,
         label: labelOf(bill),
         projectId: groupBy === 'project' ? openableProjectId(bill) : undefined,
         byMonth: new Map<string, number>(),
         total: 0,
      };
      group.byMonth.set(bill.month, (group.byMonth.get(bill.month) ?? 0) + bill.vnd);
      group.total += bill.vnd;
      groups.set(key, group);
   }
   return [...groups.values()]
      .filter((group) => group.total > 0)
      .toSorted((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'en'));
}

/* ---------------------------------- Months --------------------------------- */

/** Bills of the month before that one project has not recorded in this month yet. */
export interface PendingCopy {
   project: CostBill['project'];
   bills: CostBill[];
}

/** Empty for deleted projects, which are read-only. */
export function pendingCopies(bills: CostBill[], month: string): PendingCopy[] {
   const keyOf = (bill: CostBill) => `${ownerOf(bill)}:${nameKeyOf(bill)}`;
   const recorded = new Set(bills.filter((bill) => bill.month === month).map(keyOf));
   const before = previousMonth(month);
   const missing = bills.filter(
      (bill) => bill.month === before && !bill.project?.deleted && !recorded.has(keyOf(bill))
   );
   return [...Map.groupBy(missing, ownerOf).values()].map((group) => ({
      project: group[0].project,
      bills: group,
   }));
}

export interface MonthSection {
   month: string;
   bills: CostBill[];
   total: number;
   pending: PendingCopy[];
}

/** `bills` include those of the month before, which can be copied. */
export function monthSection(month: string, bills: CostBill[], currentMonth: string): MonthSection {
   const recorded = bills.filter((bill) => bill.month === month);
   const isCopyable = month === currentMonth || month === previousMonth(currentMonth);
   return {
      month,
      bills: recorded,
      total: recorded.reduce((sum, bill) => sum + bill.vnd, 0),
      pending: isCopyable ? pendingCopies(bills, month) : [],
   };
}

export const monthsOfYear = (year: number) =>
   Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);

/** The same month of another year, but never a month that this year has yet to reach. */
export function inYear(month: string, year: number, currentMonth: string) {
   const next = `${year}${month.slice(4)}`;
   return currentMonth.startsWith(`${year}-`) && next > currentMonth ? currentMonth : next;
}

/* ---------------------------------- Chart ---------------------------------- */

export interface CostSeries {
   /** `slot-1` to `slot-12`, or `other`. */
   id: string;
   label: string;
   color: string;
   projectId?: string;
   groupKeys: string[];
}

/**
 * The twelve largest visible groups, plus one series for the rest. Colours come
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
         projectId: group.projectId,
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

export interface CostChangeRow {
   month: string;
   /** VND more, or less when negative, than in the month before. */
   change: number;
   /** Groups whose amount changed, largest change first. */
   groups: { key: string; label: string; change: number }[];
}

/** Starts at the second month: the one before the period is not loaded. */
export function changeRows(months: string[], groups: CostGroup[]): CostChangeRow[] {
   return months.slice(1).map((month, index) => {
      const changes = groups.map(({ key, label, byMonth }) => ({
         key,
         label,
         change: (byMonth.get(month) ?? 0) - (byMonth.get(months[index]) ?? 0),
      }));
      return {
         month,
         change: changes.reduce((sum, group) => sum + group.change, 0),
         groups: changes
            .filter(({ change }) => change !== 0)
            .toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change)),
      };
   });
}

/* --------------------------------- Summary --------------------------------- */

export function summarize(months: string[], bills: CostBill[]) {
   const totals = months.map((month) =>
      bills.reduce((sum, bill) => sum + (bill.month === month ? bill.vnd : 0), 0)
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
