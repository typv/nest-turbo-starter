import type { Locale } from '@/i18n/locale';
import en from '../locales/en.json';
import vi from '../locales/vi.json';

export type { Locale };

type Translations = Record<keyof typeof en, string>;

const translations: Record<Locale, Translations> = {
   en,
   vi,
};

export function t(key: string, locale: Locale): string {
   return (translations[locale] as Record<string, string>)[key] ?? key;
}
