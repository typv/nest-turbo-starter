import assert from 'node:assert/strict';
import test from 'node:test';
import { parseWholeAmount, targetProgress, toLocalDateTime } from './target-progress';

test('progress is rounded down until the target is reached', () => {
   assert.deepEqual(targetProgress({ achieved: 0, targetValue: 3 }), {
      percent: 0,
      isReached: false,
      remaining: 3,
      exceeded: 0,
   });
   assert.equal(targetProgress({ achieved: 996, targetValue: 1000 }).percent, 99);
   assert.deepEqual(targetProgress({ achieved: 1000, targetValue: 1000 }), {
      percent: 100,
      isReached: true,
      remaining: 0,
      exceeded: 0,
   });
   assert.deepEqual(targetProgress({ achieved: 1250, targetValue: 1000 }), {
      percent: 125,
      isReached: true,
      remaining: 0,
      exceeded: 250,
   });
});

test('amounts are whole numbers within the limit', () => {
   assert.equal(parseWholeAmount(' 5000000 '), 5_000_000);
   assert.equal(parseWholeAmount('1000000000000'), 1_000_000_000_000);
   for (const text of ['', '0', '-1', '1.5', '1e3', '1.000', '1000000000001']) {
      assert.equal(parseWholeAmount(text), null, text);
   }
});

test('a date-time input shows local time and reads back to the same minute', () => {
   const date = new Date(2026, 11, 29, 8, 5, 40);
   assert.equal(toLocalDateTime(date), '2026-12-29T08:05');
   assert.equal(new Date(toLocalDateTime(date)).getTime(), new Date(2026, 11, 29, 8, 5).getTime());
});
