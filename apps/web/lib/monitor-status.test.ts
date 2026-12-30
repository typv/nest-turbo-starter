import assert from 'node:assert/strict';
import test from 'node:test';
import { englishTranslator } from '../i18n/testing';
import {
   displayStatus,
   formatOutage,
   formatUptime,
   isBlockedAddress,
   isWebAddress,
   monitorErrorText,
} from './monitor-status';

const t = englishTranslator('uptime');

test('every failure has a reason, also one this version does not know', () => {
   assert.equal(monitorErrorText('http_503', t), 'HTTP 503');
   for (const code of ['timeout', 'dns', 'tls', 'connection', 'blocked_address', 'new_code']) {
      assert.ok(monitorErrorText(code, t).length > 5, code);
      assert.ok(!monitorErrorText(code, t).includes('_'), code);
   }
});

test('percentages use the decimal mark of the language, without needless zeros', () => {
   assert.equal(formatUptime(99.98, 'vi'), '99,98%');
   assert.equal(formatUptime(99.98, 'en'), '99.98%');
   assert.equal(formatUptime(100, 'vi'), '100%');
   assert.equal(formatUptime(0, 'en'), '0%');
});

test('outages are given in their largest units', () => {
   const start = new Date('2027-01-01T08:00:00Z');
   const after = (minutes: number) =>
      formatOutage(start, new Date(start.getTime() + minutes * 60_000), t);
   assert.equal(after(0.3), 'under a minute');
   assert.equal(after(12), '12 min');
   assert.equal(after(60), '1 h 0 min');
   assert.equal(after(125), '2 h 5 min');
   assert.equal(after(24 * 60 + 70), '1 d 1 h');
});

test('a paused server is neither up nor down', () => {
   assert.equal(displayStatus({ enabled: false, status: 'pending' }), 'paused');
   assert.equal(displayStatus({ enabled: true, status: 'down' }), 'down');
});

test('only http and https addresses can be sent', () => {
   for (const value of ['https://api.example.com/health', 'HTTP://example.com:8080']) {
      assert.ok(isWebAddress(value), value);
   }
   for (const value of ['', 'example.com', 'ftp://example.com', 'https://', 'http://a b']) {
      assert.ok(!isWebAddress(value), value);
   }
});

test('recognises the answer for a private address', () => {
   assert.ok(isBlockedAddress({ data: { errorCode: 'blocked_address' } }));
   assert.ok(!isBlockedAddress(new Error('offline')));
   assert.ok(!isBlockedAddress(null));
});
