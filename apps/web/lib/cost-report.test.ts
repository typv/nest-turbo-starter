import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { englishTranslator } from '../i18n/testing';
import type { CostItem } from '../services/costs.service';
import {
   type AmountDraft,
   chartRows,
   chartSeries,
   createCostFormatters,
   endDate,
   filterCosts,
   groupCosts,
   nextPriceMonth,
   parseAmount,
   periodProblem,
   priceInEffect,
   projectOptions,
   recentMonths,
   SHARED_COSTS,
   splitDate,
   startDate,
   summarize,
   toDate,
   toVnd,
} from './cost-report';

const t = englishTranslator('catalog');

const MONTHS = ['2026-01', '2026-02', '2026-03'];

function cost(id: string, values: (number | null)[], changes: Partial<CostItem> = {}): CostItem {
   return {
      id,
      name: id,
      kind: 'monthly',
      project: { id: 'p1', name: 'Alpha', deleted: false },
      billing: 'prepaid',
      startMonth: '2026-01',
      startDay: null,
      endMonth: null,
      endDay: null,
      prices: [{ month: '2026-01', amount: 1, currency: 'VND', exchangeRate: 1 }],
      monthly: values.flatMap((vnd, index) =>
         vnd === null
            ? []
            : [
                 {
                    month: MONTHS[index],
                    vnd,
                    priceMonth: '2026-01',
                    paidDay: null,
                    usedDays: null,
                 },
              ]
      ),
      ...changes,
   };
}

describe('months', () => {
   it('ends at the current month and crosses years', () => {
      assert.deepEqual(recentMonths(3, new Date(2026, 1, 28)), ['2025-12', '2026-01', '2026-02']);
      assert.deepEqual(recentMonths(2, new Date(2026, 2, 31)), ['2026-02', '2026-03']);
   });

   it('accepts a period of 1 to 24 months in order', () => {
      assert.equal(periodProblem('2026-03', '2026-03'), null);
      assert.equal(periodProblem('2025-02', '2027-01'), null);
      assert.equal(periodProblem('2025-01', '2027-01'), 'tooManyMonths');
      assert.equal(periodProblem('2026-04', '2026-03'), 'startAfterEnd');
   });

   it('formats a month for people', () => {
      assert.equal(createCostFormatters('en').formatMonth('2026-07'), 'Jul 2026');
   });
});

describe('dates', () => {
   it('shows the 31st as the last day of a shorter month', () => {
      const item = cost('a', [], { startMonth: '2026-02', startDay: 31 });
      assert.equal(startDate(item), '2026-02-28');
      assert.equal(startDate({ ...item, startDay: null }), null);
   });

   it('ends on the last day of the month unless a day is set', () => {
      assert.equal(endDate(cost('a', [])), null);
      assert.equal(endDate(cost('a', [], { endMonth: '2028-02' })), '2028-02-29');
      assert.equal(endDate(cost('a', [], { endMonth: '2028-02', endDay: 3 })), '2028-02-03');
   });

   it('reads, splits and formats a date', () => {
      assert.equal(toDate(new Date(2026, 11, 5)), '2026-12-05');
      assert.deepEqual(splitDate('2026-12-05'), { month: '2026-12', day: 5 });
      assert.equal(createCostFormatters('en').formatDate('2026-12-05'), 'Dec 5, 2026');
      assert.equal(createCostFormatters('vi').formatDate('2026-12-05'), '05/12/2026');
   });
});

describe('filtering and grouping', () => {
   const items = [
      cost('vps', [100, 100, 100]),
      cost('domain', [null, 500, null], { kind: 'one_time' }),
      cost('office', [50, 50, 50], { project: null }),
      cost('old', [70, null, null], { project: { id: 'p2', name: 'Beta', deleted: true } }),
      cost('future', [null, null, null]),
   ];

   it('filters by project, shared costs and kind', () => {
      const ids = (projectId: string | null, kind: CostItem['kind'] | null) =>
         filterCosts(items, { projectId, kind }).map((item) => item.id);
      assert.deepEqual(ids('p2', null), ['old']);
      assert.deepEqual(ids(SHARED_COSTS, null), ['office']);
      assert.deepEqual(ids('p1', 'one_time'), ['domain']);
      assert.equal(ids(null, null).length, 5);
   });

   it('groups by project, largest first, without empty groups', () => {
      assert.deepEqual(
         groupCosts(items, 'project', t).map(({ label, total }) => [label, total]),
         [
            ['Alpha', 800],
            ['Shared costs', 150],
            ['Beta (deleted)', 70],
         ]
      );
      assert.equal(
         groupCosts(items, 'item', t).some((group) => group.key === 'future'),
         false
      );
   });

   it('adds up to the same total however it is grouped', () => {
      const totals = (['project', 'item', 'kind'] as const).map((by) =>
         groupCosts(items, by, t).reduce((sum, group) => sum + group.total, 0)
      );
      assert.deepEqual(totals, [1020, 1020, 1020]);
   });

   it('tells costs with the same name apart by project', () => {
      const same = [
         cost('a', [2, null, null], { name: 'VPS' }),
         cost('b', [1, null, null], { name: 'VPS', project: null }),
      ];
      assert.deepEqual(
         groupCosts(same, 'item', t).map((group) => group.label),
         ['VPS · Alpha', 'VPS · Shared costs']
      );
   });

   it('lists each project once for the filter', () => {
      assert.deepEqual(projectOptions(items, t), [
         { value: SHARED_COSTS, label: 'Shared costs' },
         { value: 'p1', label: 'Alpha' },
         { value: 'p2', label: 'Beta (deleted)' },
      ]);
   });
});

describe('chart series', () => {
   const items = Array.from({ length: 8 }, (_, index) =>
      cost(`c${index}`, [800 - index * 100, null, null])
   );
   const all = groupCosts(items, 'item', t);

   it('keeps five groups and folds the rest into one', () => {
      const series = chartSeries(all, all, t);
      assert.deepEqual(
         series.map((entry) => entry.label),
         ['c0', 'c1', 'c2', 'c3', 'c4', 'Other (3)']
      );
      const rows = chartRows(MONTHS, all, series);
      assert.equal(rows[0].values.other, 300 + 200 + 100);
      assert.equal(rows[0].total, 3600);
      assert.equal(rows[1].total, 0);
   });

   it('keeps the days of a series that is a single cost', () => {
      const entry = { priceMonth: '2026-01', paidDay: null, usedDays: 17 };
      const server = cost('server', [], { monthly: [{ ...entry, month: '2026-01', vnd: 5 }] });
      const costMonths = (by: 'item' | 'project') => {
         const groups = groupCosts([server], by, t);
         return chartRows(MONTHS, groups, chartSeries(groups, groups, t))[0].costMonths;
      };
      assert.equal(costMonths('item')['slot-1']?.usedDays, 17);
      assert.equal(costMonths('project')['slot-1'], undefined);
   });

   it('never recolours a group because others were filtered out', () => {
      const slotOf = (visible: string[]) =>
         new Map(
            chartSeries(
               all,
               all.filter((group) => visible.includes(group.key)),
               t
            ).map((entry) => [entry.groupKeys[0], entry.id])
         );
      assert.equal(slotOf(['c2', 'c4']).get('c2'), 'slot-3');
      assert.equal(slotOf(['c2', 'c4']).get('c4'), 'slot-5');
      const withSmall = slotOf(['c2', 'c7']);
      assert.equal(withSmall.get('c2'), 'slot-3');
      assert.equal(withSmall.get('c7'), 'slot-1');
   });
});

describe('summary', () => {
   it('compares the last two months and averages from the first month with a cost', () => {
      assert.deepEqual(summarize(MONTHS, [cost('a', [null, 100, 150])]), {
         current: 150,
         previous: 100,
         change: 50,
         changeRatio: 0.5,
         average: 125,
      });
   });

   it('has no ratio after an empty month and no average without costs', () => {
      assert.equal(summarize(MONTHS, [cost('a', [null, null, 5])]).changeRatio, null);
      assert.equal(summarize(MONTHS, []).average, 0);
   });
});

describe('prices', () => {
   const price = (month: string, amount: number) => ({
      month,
      amount,
      currency: 'VND' as const,
      exchangeRate: 1,
   });
   const item = cost('a', [], { prices: [price('2026-01', 1), price('2026-06', 2)] });

   it('finds the price of a month and the next change', () => {
      assert.equal(priceInEffect(item, '2026-05').amount, 1);
      assert.equal(priceInEffect(item, '2026-06').amount, 2);
      assert.equal(priceInEffect(item, '2025-01').amount, 1);
      assert.equal(nextPriceMonth(item, '2026-03'), '2026-06');
      assert.equal(nextPriceMonth(item, '2026-06'), null);
   });
});

describe('money', () => {
   it('shortens axis values', () => {
      assert.deepEqual(
         [0, 950, 1500, 1_200_000, 25_000_000, 3_400_000_000].map(
            createCostFormatters('en').formatCompactVnd
         ),
         ['0', '950', '1.5K', '1.2M', '25M', '3.4B']
      );
   });

   it('accepts only complete amounts', () => {
      const parse = (draft: AmountDraft) => parseAmount(draft, '2026-01', []);
      const own = { exchangeRate: '', followsWorkspace: false };
      const vnd = { ...own, amount: '200000', currency: 'VND' as const };
      assert.deepEqual(parse(vnd), { amount: 200000, currency: 'VND', exchangeRate: 1 });
      for (const amount of ['', ' ', '-1', '1.234', 'abc', '1e20', '2000000000000']) {
         assert.equal(parse({ ...vnd, amount }), null, amount);
      }
      const usd = { ...vnd, amount: '10.5', currency: 'USD' as const, exchangeRate: '26000' };
      assert.deepEqual(parse(usd), { amount: 10.5, currency: 'USD', exchangeRate: 26000 });
      assert.equal(parse({ ...usd, exchangeRate: '' }), null);
      assert.equal(parse({ ...usd, exchangeRate: '0' }), null);
   });

   it('follows the workspace rate of the month', () => {
      const rates = [
         { month: '2026-01', rate: 25_000 },
         { month: '2026-03', rate: 26_000 },
      ];
      const draft = {
         amount: '40',
         currency: 'USD' as const,
         exchangeRate: '',
         followsWorkspace: true,
      };
      const value = parseAmount(draft, '2026-01', rates)!;
      assert.equal(value.exchangeRate, null);
      assert.equal(toVnd(value, '2026-02', rates), 1_000_000);
      assert.equal(toVnd(value, '2026-03', rates), 1_040_000);
      assert.equal(toVnd({ ...value, exchangeRate: 20_000 }, '2026-03', rates), 800_000);
      const vnd = parseAmount({ ...draft, currency: 'VND' }, '2026-01', rates);
      assert.equal(vnd?.exchangeRate, 1);
   });
});
