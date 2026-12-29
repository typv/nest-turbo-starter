import assert from 'node:assert/strict';
import test from 'node:test';
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import en from '../messages/en';
import vi from '../messages/vi';

type MessageTree = { [key: string]: string | MessageTree };

function flatten(tree: MessageTree, prefix = ''): [string, string][] {
   return Object.entries(tree).flatMap(([key, value]) =>
      typeof value === 'string'
         ? [[prefix + key, value] as [string, string]]
         : flatten(value, `${prefix}${key}.`)
   );
}

/** Names of the values and tags a message needs, e.g. ["count", "<link>"]. */
function placeholders(elements: MessageFormatElement[]): string[] {
   return elements.flatMap((element) => {
      switch (element.type) {
         case TYPE.literal:
         case TYPE.pound:
            return [];
         case TYPE.tag:
            return [`<${element.value}>`, ...placeholders(element.children)];
         case TYPE.select:
         case TYPE.plural:
            return [
               element.value,
               ...Object.values(element.options).flatMap((option) => placeholders(option.value)),
            ];
         default:
            return [element.value];
      }
   });
}

const placeholderList = (message: string) => [...new Set(placeholders(parse(message)))].sort();

const english = new Map(flatten(en));
const vietnamese = new Map(flatten(vi));

test('both languages have the same messages', () => {
   assert.deepEqual([...vietnamese.keys()].sort(), [...english.keys()].sort());
});

test('no message is empty', () => {
   for (const [key, message] of [...english, ...vietnamese]) {
      assert.ok(message.trim(), key);
   }
});

test('translations use the same values and tags', () => {
   for (const [key, message] of english) {
      assert.deepEqual(placeholderList(vietnamese.get(key) ?? ''), placeholderList(message), key);
   }
});
