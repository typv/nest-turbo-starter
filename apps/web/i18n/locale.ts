export const LOCALES = ['en', 'vi'] as const;

export type Locale = (typeof LOCALES)[number];

/** Each language is named in itself, so readers can find theirs. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', vi: 'Tiếng Việt' };

export const DEFAULT_LOCALE: Locale = 'en';

export const LOCALE_COOKIE = 'locale';

/** The locale to show for a stored cookie value; anything unknown falls back to English. */
export function resolveLocale(value: string | null | undefined): Locale {
   return LOCALES.find((locale) => locale === value) ?? DEFAULT_LOCALE;
}
