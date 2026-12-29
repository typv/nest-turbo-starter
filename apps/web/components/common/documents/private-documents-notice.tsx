'use client';

import { Lock } from 'lucide-react';
import { useTranslations } from 'use-intl';

/** Shown to workspace members who are not part of the project. */
export function PrivateDocumentsNotice() {
   const t = useTranslations('workspace');

   return (
      <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
         <Lock className="size-8 text-muted-foreground" aria-hidden />
         <p className="text-sm font-medium">{t('theseDocumentsArePrivateTo')}</p>
         <p className="max-w-sm text-sm text-muted-foreground">{t('onlyTheProjectLeadProject')}</p>
      </div>
   );
}
