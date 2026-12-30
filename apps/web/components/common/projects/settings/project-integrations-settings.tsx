'use client';

import QueryErrorState from '@/components/common/query-error-state';
import { SettingsSection, SettingsShell } from '@/components/common/settings/shared';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
   telegramIntegrationKey,
   telegramIntegrationService,
   type TelegramScope,
} from '@/services/project-telegram-integration.service';
import { useQuery } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { ProjectLarkGroups } from './project-lark-groups';
import { ProjectTelegramLinkDialog } from './project-telegram-link-dialog';
import { ProjectTelegramSubscriptionRow } from './project-telegram-subscription-row';
import { useTranslations } from 'use-intl';

/** Project settings tab: chat integrations. */
export function ProjectIntegrationsSettings({ projectId }: { projectId: string }) {
   const t = useTranslations('projects');

   const scope: TelegramScope = { type: 'project', id: projectId };
   const [linkOpen, setLinkOpen] = useState(false);
   const query = useQuery({
      queryKey: telegramIntegrationKey(scope),
      queryFn: () => telegramIntegrationService.get(scope),
   });
   const data = query.data;

   return (
      <SettingsShell title={t('projectSettings')}>
         <SettingsSection
            title={t('telegram')}
            description={t('postThisProjectsActivityTo')}
            action={
               data?.canManage ? (
                  <Button type="button" size="sm" onClick={() => setLinkOpen(true)}>
                     <Send className="size-4" />
                     {t('connectGroup')}
                  </Button>
               ) : undefined
            }
         >
            {query.isLoading && (
               <div className="flex flex-col gap-2" aria-busy="true">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
               </div>
            )}
            {query.isError && (
               <QueryErrorState
                  subject={t('telegramGroups')}
                  error={query.error}
                  onRetry={() => query.refetch()}
               />
            )}
            {data && data.subscriptions.length === 0 && (
               <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                  {t('noTelegramGroupsConnected')}
                  {!data.canManage && ` ${t('askToConnectTelegram')}`}
               </p>
            )}
            {data && data.subscriptions.length > 0 && (
               <ul className="rounded-lg border divide-y divide-border/60">
                  {data.subscriptions.map((subscription) => (
                     <ProjectTelegramSubscriptionRow
                        key={subscription.id}
                        scope={scope}
                        subscription={subscription}
                        eventTypes={data.eventTypes}
                        disconnectDescription={t('theGroupStopsReceivingProject')}
                        canManage={data.canManage}
                     />
                  ))}
               </ul>
            )}
         </SettingsSection>

         <ProjectLarkGroups projectId={projectId} />

         {data?.canManage && (
            <ProjectTelegramLinkDialog
               scope={scope}
               description={t('projectActivityWillBePosted')}
               open={linkOpen}
               onOpenChange={setLinkOpen}
            />
         )}
      </SettingsShell>
   );
}
