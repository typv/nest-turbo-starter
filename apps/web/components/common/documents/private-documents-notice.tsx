'use client';

import { Lock } from 'lucide-react';
import { useDriveRoutes } from '@/hooks/use-drive-routes';
import type { Drive } from '@/lib/drive';
import { DocumentsBreadcrumbs } from './documents-breadcrumbs';
import { useTranslations } from 'use-intl';

/** Shown to workspace members who are not part of the project. */
export function PrivateDocumentsNotice({ drive }: { drive: Drive }) {
   const t = useTranslations('workspace');
   const { location } = useDriveRoutes(drive);

   return (
      <div className="w-full min-h-full">
         {location === 'workspace' && (
            <div className="px-6 py-2 border-b border-border/50">
               <DocumentsBreadcrumbs drive={drive} crumbs={[]} />
            </div>
         )}
         <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
            <Lock className="size-8 text-muted-foreground" aria-hidden />
            <p className="text-sm font-medium">{t('theseDocumentsArePrivateTo')}</p>
            <p className="max-w-sm text-sm text-muted-foreground">
               {t('onlyTheProjectLeadProject')}
            </p>
         </div>
      </div>
   );
}
