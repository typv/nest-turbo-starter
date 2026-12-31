'use client';

import { useTranslations } from 'use-intl';
import { TargetGroupsSheet } from '@/components/common/targets/target-groups-sheet';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useIsWorkspaceAdmin } from '@/hooks/queries/use-workspaces-query';

export default function RecurringTasksHeader() {
   const t = useTranslations('recurringTasks');
   const canManage = useIsWorkspaceAdmin();

   return (
      <div className="flex h-10 w-full items-center gap-2 border-b px-6 py-1.5">
         <SidebarTrigger />
         <h1 className="text-sm font-medium">{t('recurringTasks')}</h1>
         {canManage && <TargetGroupsSheet />}
      </div>
   );
}
