import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveLocale } from './locale';

test('uses the stored language', () => {
   assert.equal(resolveLocale('vi'), 'vi');
   assert.equal(resolveLocale('en'), 'en');
});

test('falls back to English when the cookie is missing or unknown', () => {
   for (const value of [undefined, null, '', 'xx', 'VI', 'vi-VN']) {
      assert.equal(resolveLocale(value), 'en');
   }
});
