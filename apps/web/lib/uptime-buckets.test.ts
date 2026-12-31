import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCallTime, formatPeriod, toUptimeBuckets } from './uptime-buckets';

const HOUR_MS = 60 * 60_000;
const now = new Date(2027, 0, 31, 10, 30);
const ago = (hours: number, checks = 60, failures = 0) => ({
   hour: new Date(new Date(2027, 0, 31, 10).getTime() - hours * HOUR_MS).toISOString(),
   checks,
   failures,
});
const sum = (items: { checks: number; failures: number }[]) => [
   items.reduce((total, { checks }) => total + checks, 0),
   items.reduce((total, { failures }) => total + failures, 0),
];

test('a day is divided into its 24 hours, also those without checks', () => {
   const buckets = toUptimeBuckets([ago(23, 60, 2), ago(0, 30, 1)], 'day', now);
   assert.equal(buckets.length, 24);
   assert.deepEqual(sum(buckets.slice(0, 1)), [60, 2]);
   assert.deepEqual(sum(buckets.slice(-1)), [30, 1]);
   assert.deepEqual(sum(buckets.slice(1, -1)), [0, 0]);
});

test('every check of a week or month is in exactly one part', () => {
   for (const [window, length] of [
      ['week', 168],
      ['month', 720],
   ] as const) {
      const hours = Array.from({ length }, (_, index) => ago(index, 60, index % 7 === 0 ? 1 : 0));
      const buckets = toUptimeBuckets(hours, window, now);
      assert.deepEqual(sum(buckets), sum(hours), window);
      for (const [index, bucket] of buckets.entries()) {
         if (index > 0) assert.deepEqual(bucket.start, buckets[index - 1].end);
      }
      assert.ok(buckets.at(-1)!.end > now);
   }
});

test('longer windows follow the clock of the reader', () => {
   const [, ...week] = toUptimeBuckets([], 'week', now);
   assert.ok(week.every(({ start }) => start.getHours() % 6 === 0));
   const [, ...month] = toUptimeBuckets([], 'month', now);
   assert.ok(month.every(({ start }) => start.getHours() === 0));
   assert.ok(month.length <= 30);
});

test('periods name the hours, and whole days only their date', () => {
   const at = (day: number, hour: number) => new Date(2027, 0, day, hour);
   assert.match(formatPeriod(at(31, 8), at(31, 9), 'en'), /1\/31.*8:00.*9:00/);
   assert.match(formatPeriod(at(31, 14), at(31, 15), 'vi'), /14:00.*15:00.*31\/1/);
   assert.equal(formatPeriod(at(30, 0), at(31, 0), 'vi'), '30/1/2027');
});

test('call times are given in seconds', () => {
   assert.equal(formatCallTime(212, 'en'), '0.21 sec');
   assert.match(formatCallTime(212, 'vi'), /^0,21\sgiây$/);
   assert.match(formatCallTime(10_003, 'vi'), /^10\sgiây$/);
});
