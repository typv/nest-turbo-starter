import { changeRate, type MonthRate, rateAt } from './exchange-rates';

const at = (month: string, rate: number): MonthRate => ({ month, rate });
const rates = [at('2026-12', 26_000), at('2027-02', 26_500)];

describe('rateAt', () => {
  it('follows the latest rate and reaches back from the first one', () => {
    expect(
      ['2026-01', '2026-12', '2027-01', '2027-02', '2030-01'].map((month) =>
        rateAt(rates, month),
      ),
    ).toEqual([26_000, 26_000, 26_000, 26_500, 26_500]);
    expect(rateAt([], '2026-01')).toBeUndefined();
  });
});

describe('changeRate', () => {
  it('changes the following months until the next rate', () => {
    expect(changeRate(rates, '2027-04', 27_000, 'onward')).toEqual([
      ...rates,
      at('2027-04', 27_000),
    ]);
    const corrected = changeRate(rates, '2026-12', 25_000, 'onward');
    expect(corrected).toEqual([at('2026-12', 25_000), at('2027-02', 26_500)]);
    expect(rates[0].rate).toBe(26_000);
  });

  it.each(['2026-05', '2026-12', '2027-01', '2027-02', '2027-06'])(
    'changes %s alone and no month around it',
    (month) => {
      const changed = changeRate(rates, month, 1, 'month');
      const months = ['2025-12', '2026-04', '2026-05', '2026-06', '2026-11', '2026-12'];
      for (const other of [
        ...months,
        '2027-01',
        '2027-02',
        '2027-03',
        '2027-06',
        '2027-07',
      ]) {
        expect([other, rateAt(changed, other)]).toEqual([
          other,
          other === month ? 1 : rateAt(rates, other),
        ]);
      }
    },
  );

  it('starts with a single rate', () => {
    expect(changeRate([], '2026-12', 26_000, 'month')).toEqual([at('2026-12', 26_000)]);
  });
});
