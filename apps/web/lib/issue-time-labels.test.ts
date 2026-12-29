import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { englishTranslator } from '../i18n/testing';
import { formatTimeInStatus } from './issue-time-labels';

const t = englishTranslator('catalog');

const now = Date.parse('2026-12-02T12:00:00.000Z');
const ago = (ms: number) => new Date(now - ms).toISOString();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatTimeInStatus', () => {
   it('uses the largest whole unit', () => {
      assert.equal(formatTimeInStatus(ago(30_000), t, now), '<1m');
      assert.equal(formatTimeInStatus(ago(5 * MINUTE), t, now), '5m');
      assert.equal(formatTimeInStatus(ago(3 * HOUR), t, now), '3h');
      assert.equal(formatTimeInStatus(ago(2 * DAY), t, now), '2d');
      assert.equal(formatTimeInStatus(ago(15 * DAY), t, now), '2w');
      assert.equal(formatTimeInStatus(ago(70 * DAY), t, now), '2mo');
      assert.equal(formatTimeInStatus(ago(400 * DAY), t, now), '1y');
   });

   it('returns nothing for missing, invalid, or future timestamps', () => {
      assert.equal(formatTimeInStatus(undefined, t, now), undefined);
      assert.equal(formatTimeInStatus('not a date', t, now), undefined);
      assert.equal(formatTimeInStatus(new Date(now + HOUR).toISOString(), t, now), undefined);
   });
});
