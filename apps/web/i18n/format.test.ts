import assert from 'node:assert/strict';
import test from 'node:test';
import { createCostFormatters } from '../lib/cost-report';
import { formatTimeAgo } from '../lib/issue-time-labels';
import { createDateFormatters } from './format';
import { englishTranslator } from './testing';

const date = new Date(2026, 11, 29, 15, 4, 5);
const en = createDateFormatters('en');
const vi = createDateFormatters('vi');

test('keeps the English date patterns', () => {
   assert.equal(en.formatDate(date, 'MMM d, yyyy'), 'Dec 29, 2026');
   assert.equal(en.formatDate(date, 'MMM do'), 'Dec 29th');
   assert.equal(en.formatNumericDate(date), '12/29/2026');
});

test('writes Vietnamese dates day first', () => {
   assert.equal(vi.formatDate(date, 'MMM d, yyyy'), '29/12/2026');
   assert.equal(vi.formatDate(date, 'MMM yyyy'), '12/2026');
   assert.equal(vi.formatDate(date, 'MMM d'), '29 thg 12');
   assert.equal(vi.formatNumericDate(date), '29/12/2026');
});

test('shows a dash for a missing day', () => {
   assert.equal(en.formatDay(undefined), '—');
   assert.equal(vi.formatDay('2026-12-29'), '29 thg 12');
});

test('writes distances in the language', () => {
   const threeDaysAgo = new Date(Date.now() - 3 * 24 * 3_600_000);
   assert.equal(en.formatDistance(threeDaysAgo), '3 days ago');
   assert.equal(vi.formatDistance(threeDaysAgo), '3 ngày trước');
});

test('writes the age of an activity like the API does', () => {
   const t = englishTranslator('catalog');
   const now = date.getTime();
   const ago = (ms: number) => formatTimeAgo(new Date(now - ms).toISOString(), t, now);
   assert.equal(ago(5_000), '1m');
   assert.equal(ago(59 * 60_000), '59m');
   assert.equal(ago(5 * 3_600_000), '5h');
   assert.equal(ago(400 * 24 * 3_600_000), '400d');
});

test('shortens Vietnamese amounts with Vietnamese units', () => {
   const { formatCompactVnd } = createCostFormatters('vi');
   assert.equal(formatCompactVnd(3_400_000_000), '3,4\u00a0tỷ');
   assert.equal(formatCompactVnd(2_000_000), '2\u00a0tr');
});
