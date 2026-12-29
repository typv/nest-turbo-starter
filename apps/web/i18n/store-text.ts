import type { MessageKey, Translator } from './types';

let translate: Translator<'shared'> | null = null;

/** Gives code outside React the translator of the current page. Call it in the browser only. */
export function setStoreTranslator(translator: Translator<'shared'>) {
   translate = translator;
}

/** Text for stores and services, which cannot use hooks. */
export function storeText(
   key: MessageKey<'shared'>,
   values?: Record<string, string | number>
): string {
   return translate ? (translate as (key: string, values?: object) => string)(key, values) : key;
}
