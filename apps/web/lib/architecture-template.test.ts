import assert from 'node:assert/strict';
import { it } from 'node:test';
import mermaid from 'mermaid';
import { createTranslator } from 'use-intl';
import type { Messages } from '@/i18n/types';
import en from '@/messages/en';
import vi from '@/messages/vi';
import { architectureTemplate } from './architecture-template';

for (const [locale, messages] of [
   ['en', en],
   ['vi', vi],
] as const) {
   it(`starts with a diagram that can be drawn (${locale})`, async () => {
      const t = createTranslator<Messages, 'architecture'>({
         locale,
         messages: messages as Messages,
         namespace: 'architecture',
      });
      const diagram = /```mermaid\n([\s\S]+?)\n```/.exec(architectureTemplate(t))?.[1];
      assert.ok(diagram);
      const { svg } = await mermaid.render('template', diagram);
      assert.ok(svg.includes(messages.architecture.database), svg.slice(0, 200));
   });
}
