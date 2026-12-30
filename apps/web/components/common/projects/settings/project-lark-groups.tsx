'use client';

import { Send } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import QueryErrorState from '@/components/common/query-error-state';
import { SettingsSection } from '@/components/common/settings/shared';
import { IntegrationsLink } from '@/components/common/targets/integrations-link';
import { LarkGroupPickerDialog } from '@/components/common/targets/lark-group-picker-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useLarkGroups } from '@/hooks/queries/use-target-notifications-query';
import { ProjectTelegramSubscriptionRow } from './project-telegram-subscription-row';

/** The Lark groups that are told when a server of the project goes down. */
export function ProjectLarkGroups({ projectId }: { projectId: string }) {
   const t = useTranslations('projects');
   const tTargets = useTranslations('targets');
   const { orgId } = useParams<{ orgId: string }>();
   const scope = { type: 'project', id: projectId, channel: 'lark' } as const;
   const [isPicking, setIsPicking] = useState(false);
   const { data, error, isPending, refetch } = useLarkGroups(scope);
   const canManage = Boolean(data?.canManage);
   const isBotOn = Boolean(data?.configured && data.enabled);

   return (
      <SettingsSection
         title={tTargets('lark')}
         description={t('larkServerGroupsDescription')}
         action={
            canManage && isBotOn ? (
               <Button type="button" size="sm" onClick={() => setIsPicking(true)}>
                  <Send className="size-4" />
                  {t('connectLarkGroup')}
               </Button>
            ) : undefined
         }
      >
         {isPending && <Skeleton className="h-12 w-full" />}
         {error && !data && (
            <QueryErrorState
               subject={tTargets('larkGroupsSubject')}
               error={error}
               onRetry={() => void refetch()}
            />
         )}
         {data && !isBotOn && (
            <div className="space-y-1 text-sm text-muted-foreground">
               <p>{data.configured ? tTargets('larkDisabled') : tTargets('larkNotConfigured')}</p>
               {canManage && (
                  <IntegrationsLink workspaceId={orgId}>
                     {tTargets('openIntegrations')}
                  </IntegrationsLink>
               )}
            </div>
         )}
         {isBotOn && data?.subscriptions.length === 0 && (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
               {tTargets('noLarkGroups')}
               {!canManage && ` ${t('askToConnectTelegram')}`}
            </p>
         )}
         {data && data.subscriptions.length > 0 && (
            <ul className="divide-y divide-border/60 rounded-lg border">
               {data.subscriptions.map((subscription) => (
                  <ProjectTelegramSubscriptionRow
                     key={subscription.id}
                     scope={scope}
                     subscription={subscription}
                     disconnectDescription={t('theGroupStopsReceivingServers')}
                     canManage={canManage}
                  />
               ))}
            </ul>
         )}
         {isPicking && (
            <LarkGroupPickerDialog
               workspaceId={orgId}
               scope={scope}
               description={t('larkServerGroupPicker')}
               onClose={() => setIsPicking(false)}
            />
         )}
      </SettingsSection>
   );
}
