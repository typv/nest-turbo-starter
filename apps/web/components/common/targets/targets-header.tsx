'use client';

import { useTranslations } from 'use-intl';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useIsWorkspaceAdmin } from '@/hooks/queries/use-workspaces-query';
import { TargetNotificationsSheet } from './target-notifications-sheet';

export default function TargetsHeader() {
   const t = useTranslations('targets');
   const canManage = useIsWorkspaceAdmin();

   return (
      <div className="flex h-10 w-full items-center gap-2 border-b px-6 py-1.5">
         <SidebarTrigger />
         <h1 className="text-sm font-medium">{t('targets')}</h1>
         {canManage && <TargetNotificationsSheet />}
      </div>
   );
}
