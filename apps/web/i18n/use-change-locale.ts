import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setCookie } from '@/lib/utils/cookies';
import { LOCALE_COOKIE, type Locale } from './locale';

/** Stores the language and renders the page again in it, keeping what the user typed. */
export function useChangeLocale() {
   const router = useRouter();
   const [isPending, startTransition] = useTransition();
   const changeLocale = (locale: Locale) => {
      setCookie(LOCALE_COOKIE, locale, 365);
      startTransition(() => router.refresh());
   };
   return { changeLocale, isPending };
}
