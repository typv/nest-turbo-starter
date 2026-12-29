import type { NamespaceKeys, NestedKeyOf, useTranslations } from 'use-intl';
import type en from '@/messages/en';
import type { Locale } from './locale';

export type Messages = typeof en;

declare module 'use-intl' {
   interface AppConfig {
      Locale: Locale;
      Messages: Messages;
   }
}

/** The `t` function of a namespace, for helpers that are called with one. */
export type Translator<Namespace extends NamespaceKeys<Messages, NestedKeyOf<Messages>>> =
   ReturnType<typeof useTranslations<Namespace>>;

/** Keys of a flat namespace, for constants that name a label before it can be translated. */
export type MessageKey<Namespace extends keyof Messages> = keyof Messages[Namespace] & string;
