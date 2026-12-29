'use client';

import { PlaceholderConfig } from './placeholder-sections';
import { useTranslations } from 'use-intl';

/**
 * Explicit unsupported state for settings without a backend contract. It must
 * not expose fake records or inert create/filter controls.
 */
export default function SettingsPlaceholder({ config }: { config: PlaceholderConfig }) {
   const t = useTranslations('settings');

   return (
      <div className="w-full overflow-y-auto h-full">
         <div className="max-w-4xl mx-auto px-6 py-10">
            <h1 className="text-2xl font-medium">{t(config.titleKey)}</h1>
            {config.descriptionKey && (
               <p className="text-sm text-muted-foreground mt-1">{t(config.descriptionKey)}</p>
            )}

            <div className="mt-8 max-w-xl rounded-lg border border-dashed border-border/70 p-6">
               <p className="text-sm font-medium">{t('notAvailableInThisDeployment')}</p>
               <p className="mt-2 text-sm text-muted-foreground">
                  {t('titleHasNoConnectedBackend', { title: t(config.titleKey) })}
               </p>
            </div>
         </div>
      </div>
   );
}
