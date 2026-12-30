import assert from 'node:assert/strict';
import test from 'node:test';
import { createTranslator } from 'use-intl/core';
import type { Translator } from '@/i18n/types';
import en from '../messages/en';
import { describeTelegramError } from './integration-event-labels';

const t = createTranslator({
   locale: 'en',
   messages: en,
   namespace: 'catalog',
}) as Translator<'catalog'>;
const describe = (code: string | null) => describeTelegramError(code, t);

const CAUSES: [codes: string[], text: string][] = [
   [['bot_removed', 'telegram_403'], en.catalog.telegramError.botRemoved],
   [['telegram_no_rights'], en.catalog.telegramError.noRights],
   [['telegram_chat_not_found'], en.catalog.telegramError.chatNotFound],
   [['lark_230002', 'lark_230034'], en.catalog.larkError.botRemoved],
   [['lark_230018', 'lark_230035'], en.catalog.larkError.noRights],
   [['lark_230027', 'lark_230006', 'lark_99991672'], en.catalog.larkError.appPermission],
   [['lark_230075'], en.catalog.larkError.encryptedGroup],
   [['lark_auth'], en.catalog.larkError.credentials],
];

for (const [codes, text] of CAUSES) {
   test(`${codes.join(' and ')} explain what to fix`, () => {
      for (const code of codes) assert.equal(describe(code), text);
   });
}

test('other codes are shown as they are', () => {
   assert.equal(describe('lark_99999'), 'Delivery problem (lark_99999).');
   assert.equal(describe('telegram_500'), 'Delivery problem (telegram_500).');
   assert.equal(describe(null), null);
});
