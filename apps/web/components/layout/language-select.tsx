'use client';

import { useLocale, useTranslations } from 'use-intl';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { LOCALE_NAMES, LOCALES, type Locale } from '@/i18n/locale';
import { useChangeLocale } from '@/i18n/use-change-locale';
import { cn } from '@/lib/utils';

export function LanguageSelect({ className }: { className?: string }) {
   const locale = useLocale();
   const t = useTranslations('common');
   const { changeLocale, isPending } = useChangeLocale();

   return (
      <Select
         value={locale}
         onValueChange={(value) => changeLocale(value as Locale)}
         disabled={isPending}
      >
         <SelectTrigger
            className={cn('h-8 w-auto gap-2 text-xs', className)}
            aria-label={t('language')}
         >
            <SelectValue />
         </SelectTrigger>
         <SelectContent>
            {LOCALES.map((value) => (
               <SelectItem key={value} value={value} lang={value}>
                  {LOCALE_NAMES[value]}
               </SelectItem>
            ))}
         </SelectContent>
      </Select>
   );
}
