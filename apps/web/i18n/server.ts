import { cookies } from 'next/headers';
import { createTranslator } from 'use-intl/core';
import { LOCALE_COOKIE, resolveLocale, type Locale } from './locale';
import type { Messages } from './types';

const loadMessages: Record<Locale, () => Promise<{ default: Messages }>> = {
   en: () => import('@/messages/en'),
   vi: () => import('@/messages/vi'),
};

export async function getLocale() {
   return resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);
}

/** Locale and messages of the current request, for server components. */
export async function getRequestMessages() {
   const locale = await getLocale();
   const { default: messages } = await loadMessages[locale]();
   return { locale, messages };
}

export async function getTranslator<Namespace extends keyof Messages>(namespace: Namespace) {
   const { locale, messages } = await getRequestMessages();
   return createTranslator<Messages, Namespace>({ locale, messages, namespace });
}
