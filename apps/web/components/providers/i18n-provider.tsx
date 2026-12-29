'use client';

import * as React from 'react';
import { IntlProvider, useTranslations } from 'use-intl';
import type { Locale } from '@/i18n/locale';
import { setStoreTranslator } from '@/i18n/store-text';
import type { Messages } from '@/i18n/types';

interface I18nProviderProps {
   locale: Locale;
   messages: Messages;
   children: React.ReactNode;
}

/** An effect never runs on the server, where one translator would be shared by all requests. */
function StoreTranslator() {
   const t = useTranslations('shared');
   React.useEffect(() => setStoreTranslator(t), [t]);
   return null;
}

export function I18nProvider({ locale, messages, children }: I18nProviderProps) {
   return (
      // Dates are formatted by useFormatters, so this zone never reaches the screen. Without one,
      // use-intl logs an error for every page the server renders.
      <IntlProvider locale={locale} messages={messages} timeZone="UTC">
         <StoreTranslator />
         {children}
      </IntlProvider>
   );
}
