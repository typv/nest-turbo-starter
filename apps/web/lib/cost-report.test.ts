import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { englishTranslator } from '../i18n/testing';
import type { CostBill } from '../services/costs.service';
import {
   type AmountDraft,
   changeRows,
   chartRows,
   chartSeries,
   createCostFormatters,
   filterBills,
   groupCosts,
   inYear,
   monthSection,
   monthsOfYear,
   parseAmount,
   pendingCopies,
   periodProblem,
   projectOptions,
   recentMonths,
   SHARED_COSTS,
   summarize,
   toVnd,
} from './cost-report';

const t = englishTranslator('catalog');

const MONTHS = ['2026-01', '2026-02', '2026-03'];

const ALPHA = { id: 'p1', name: 'Alpha', deleted: false };

/** One bill per amount, in consecutive months. */
function bills(
   name: string,
   values: (number | null)[],
   changes: Partial<CostBill> = {}
): CostBill[] {
   return values.flatMap((vnd, index) =>
      vnd === null
         ? []
         : [
              {
                 id: `${name}-${index}`,
                 name,
                 note: null,
                 project: ALPHA,
                 month: MONTHS[index],
                 paymentDate: null,
                 amount: vnd,
                 currency: 'VND',
                 exchangeRate: 1,
                 vnd,
                 files: [],
                 ...changes,
              },
           ]
   );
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

describe('filtering and grouping', () => {
   const recorded = [
      ...bills('vps', [100, 100, 100]),
      ...bills('domain', [null, 500]),
      ...bills('office', [50, 50, 50], { project: null }),
      ...bills('old', [70], { project: { id: 'p2', name: 'Beta', deleted: true } }),
      ...bills('free', [0]),
   ];

   it('filters by project and shared costs', () => {
      const names = (projectId: string | null) => [
         ...new Set(filterBills(recorded, projectId).map((bill) => bill.name)),
      ];
      assert.deepEqual(names('p2'), ['old']);
      assert.deepEqual(names(SHARED_COSTS), ['office']);
      assert.equal(names(null).length, 5);
   });

   it('groups by project, largest first, without empty groups', () => {
      assert.deepEqual(
         groupCosts(recorded, 'project', t).map(({ label, total }) => [label, total]),
         [
            ['Alpha', 800],
            ['Shared costs', 150],
            ['Beta (deleted)', 70],
         ]
      );
      assert.ok(!groupCosts(recorded, 'item', t).some((group) => group.label === 'free'));
   });

   it('joins the bills of one cost, however its name was typed', () => {
      const typed = [...bills('AWS', [1]), ...bills(' aws', [null, 2])];
      assert.deepEqual(
         groupCosts(typed, 'item', t).map(({ label, total }) => [label, total]),
         [['AWS', 3]]
      );
   });

   it('tells costs with the same name apart by project', () => {
      const same = [...bills('VPS', [2, 2]), ...bills('VPS', [1], { project: null })];
      assert.deepEqual(
         groupCosts(same, 'item', t).map((group) => group.label),
         ['VPS · Alpha', 'VPS · Shared costs']
      );
   });

   it('lists each project once for the filter', () => {
      assert.deepEqual(projectOptions(recorded, t), [
         { value: SHARED_COSTS, label: 'Shared costs' },
         { value: 'p1', label: 'Alpha' },
         { value: 'p2', label: 'Beta (deleted)' },
      ]);
   });
});

describe('month sections', () => {
   const names = (copies: ReturnType<typeof pendingCopies>) =>
      copies.map(({ project, bills: missing }) => [
         project?.name ?? null,
         missing.map((bill) => bill.name),
      ]);

   it('offers only what the month before had and this one has not', () => {
      const recorded = [
         ...bills('VPS', [1, 1]),
         ...bills('vps ', [null, null, 1]),
         ...bills('AWS', [null, 1]),
         ...bills('Mail', [null, 1], { project: null }),
         ...bills('Gone', [null, 1], { project: { id: 'p2', name: 'Beta', deleted: true } }),
         ...bills('Once', [1]),
      ];
      assert.deepEqual(names(pendingCopies(recorded, '2026-03')), [
         ['Alpha', ['AWS']],
         [null, ['Mail']],
      ]);
      assert.deepEqual(names(pendingCopies(recorded, '2026-01')), []);
   });

   it('totals a month and offers a copy for the current month and the one before only', () => {
      const recorded = [...bills('VPS', [5]), ...bills('AWS', [2])];
      const section = monthSection('2026-01', recorded, '2026-03');
      assert.deepEqual([section.bills.length, section.total], [2, 7]);
      const pendingIn = (month: string, current: string) =>
         monthSection(month, recorded, current).pending.length;
      assert.equal(pendingIn('2026-02', '2026-02'), 1);
      assert.equal(pendingIn('2026-02', '2026-03'), 1);
      assert.equal(pendingIn('2026-02', '2026-04'), 0);
   });

   it('keeps the month when the year changes, up to the current month', () => {
      assert.equal(inYear('2026-02', 2025, '2026-03'), '2025-02');
      assert.equal(inYear('2025-12', 2026, '2026-03'), '2026-03');
      assert.equal(inYear('2025-02', 2026, '2026-03'), '2026-02');
      assert.equal(monthsOfYear(2025)[8], '2025-09');
   });
});

describe('project links', () => {
   it('opens existing projects only, and only when grouped by project', () => {
      const recorded = [
         ...bills('VPS', [3]),
         ...bills('Mail', [2], { project: null }),
         ...bills('Gone', [1], { project: { id: 'p2', name: 'Beta', deleted: true } }),
      ];
      const linked = (groupBy: 'project' | 'item') =>
         groupCosts(recorded, groupBy, t).map((group) => group.projectId);
      assert.deepEqual(linked('project'), ['p1', undefined, undefined]);
      assert.deepEqual(linked('item'), [undefined, undefined, undefined]);
   });
});

describe('chart series', () => {
   const items = Array.from({ length: 15 }, (_, index) =>
      bills(`c${index}`, [1500 - index * 100])
   ).flat();
   const all = groupCosts(items, 'item', t);

   it('gives twelve groups their own colour and folds the rest into one', () => {
      const series = chartSeries(all, all, t);
      assert.deepEqual(
         series.map((entry) => entry.label),
         [...Array.from({ length: 12 }, (_, i) => `c${i}`), 'Other (3)']
      );
      assert.equal(new Set(series.map((entry) => entry.color)).size, 13);
      const rows = chartRows(MONTHS, all, series);
      assert.equal(rows[0].values.other, 300 + 200 + 100);
      assert.equal(rows[0].total, 12000);
      assert.equal(rows[1].total, 0);
   });

   it('never recolours a group because others were filtered out', () => {
      const slotOf = (visible: string[]) =>
         new Map(
            chartSeries(
               all,
               all.filter((group) => visible.includes(group.label)),
               t
            ).map((entry) => [entry.label, entry.id])
         );
      assert.equal(slotOf(['c2', 'c4']).get('c2'), 'slot-3');
      assert.equal(slotOf(['c2', 'c4']).get('c4'), 'slot-5');
      const withSmall = slotOf(['c2', 'c14']);
      assert.equal(withSmall.get('c2'), 'slot-3');
      assert.equal(withSmall.get('c14'), 'slot-1');
   });
});

describe('monthly change', () => {
   it('compares every month with the one before and puts the largest change first', () => {
      const recorded = [
         ...bills('vps', [100, 120, 120]),
         ...bills('aws', [300, 50, 50]),
         ...bills('mail', [10, 10, null]),
      ];
      const rows = changeRows(MONTHS, groupCosts(recorded, 'item', t));
      assert.deepEqual(
         rows.map(({ month, change, groups }) => [
            month,
            change,
            groups.map((group) => [group.label, group.change]),
         ]),
         [
            [
               '2026-02',
               -230,
               [
                  ['aws', -250],
                  ['vps', 20],
               ],
            ],
            ['2026-03', -10, [['mail', -10]]],
         ]
      );
   });

   it('has nothing to compare in a period of one month', () => {
      assert.deepEqual(changeRows(['2026-01'], groupCosts(bills('a', [5]), 'item', t)), []);
   });
});

describe('summary', () => {
   it('compares the last two months and averages from the first month with a cost', () => {
      assert.deepEqual(summarize(MONTHS, bills('a', [null, 100, 150])), {
         current: 150,
         previous: 100,
         change: 50,
         changeRatio: 0.5,
         average: 125,
      });
   });

   it('has no ratio after an empty month and no average without costs', () => {
      assert.equal(summarize(MONTHS, bills('a', [null, null, 5])).changeRatio, null);
      assert.equal(summarize(MONTHS, []).average, 0);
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
      assert.equal(createCostFormatters('en').formatCompactVnd(-1_200_000), '-1.2M');
   });

   it('writes the direction of a change', () => {
      const { formatChange } = createCostFormatters('en');
      assert.deepEqual([1500, -1500, 0].map(formatChange), ['+₫1,500', '−₫1,500', '₫0']);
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
