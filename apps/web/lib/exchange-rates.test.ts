import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseRate, rateAt, rateImpact } from './exchange-rates';

const rates = [
   { month: '2026-12', rate: 26_000 },
   { month: '2027-02', rate: 26_500 },
];

describe('exchange rates', () => {
   it('uses the latest rate, or the first one for earlier months', () => {
      assert.equal(rateAt(rates, '2026-01'), 26_000);
      assert.equal(rateAt(rates, '2027-01'), 26_000);
      assert.equal(rateAt(rates, '2027-09'), 26_500);
      assert.equal(rateAt([], '2027-09'), null);
   });

   it('accepts only complete rates', () => {
      assert.equal(parseRate(' 26000.5 '), 26_000.5);
      for (const text of ['', '0', '-1', '26,000', '1.23456', '1000001']) {
         assert.equal(parseRate(text), null, text);
      }
   });

   it('names the months that a change recalculates', () => {
      assert.deepEqual(rateImpact([], '2027-01', 'onward'), { from: null, to: null });
      assert.deepEqual(rateImpact(rates, '2027-01', 'month'), { from: '2027-01', to: '2027-01' });
      assert.deepEqual(rateImpact(rates, '2027-01', 'onward'), { from: '2027-01', to: '2027-01' });
      assert.deepEqual(rateImpact(rates, '2027-02', 'onward'), { from: '2027-02', to: null });
      assert.deepEqual(rateImpact(rates, '2026-12', 'onward'), { from: null, to: '2027-01' });
   });
});
