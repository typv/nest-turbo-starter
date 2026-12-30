'use client';

import { useId, useState } from 'react';
import { Send } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { ProjectTelegramSubscriptionRow } from '@/components/common/projects/settings/project-telegram-subscription-row';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
   larkGroupScope,
   useLarkGroups,
   useRefreshTargetNotifications,
} from '@/hooks/queries/use-target-notifications-query';
import { IntegrationsLink } from './integrations-link';
import { LarkGroupPickerDialog } from './lark-group-picker-dialog';

/** The Lark groups that the workspace's targets can tell. */
export function LarkGroups({ workspaceId }: { workspaceId: string }) {
   const t = useTranslations('targets');
   const tProjects = useTranslations('projects');
   const headingId = useId();
   const [isPicking, setIsPicking] = useState(false);
   const refreshNotifications = useRefreshTargetNotifications(workspaceId);
   const { data, error, isPending, refetch } = useLarkGroups(larkGroupScope(workspaceId));
   const isBotOn = Boolean(data?.configured && data.enabled);

   return (
      <section aria-labelledby={headingId} className="space-y-3">
         <div className="flex min-h-7 items-center justify-between gap-2">
            <h3 id={headingId} className="text-sm font-medium">
               {t('lark')}
            </h3>
            {isBotOn && (
               <Button size="xs" variant="outline" onClick={() => setIsPicking(true)}>
                  <Send className="size-4" />
                  {tProjects('connectGroup')}
               </Button>
            )}
         </div>
         {isPending && <Skeleton className="h-12" />}
         {error && !data && (
            <QueryErrorState
               compact
               subject={t('larkGroupsSubject')}
               error={error}
               onRetry={() => void refetch()}
            />
         )}
         {data && !isBotOn && (
            <div className="space-y-1 text-sm text-muted-foreground">
               <p>{data.configured ? t('larkDisabled') : t('larkNotConfigured')}</p>
               <IntegrationsLink workspaceId={workspaceId}>
                  {t('openIntegrations')}
               </IntegrationsLink>
            </div>
         )}
         {isBotOn && data?.subscriptions.length === 0 && (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
               {t('noLarkGroups')}
            </p>
         )}
         {data && data.subscriptions.length > 0 && (
            <ul className="divide-y divide-border/60 rounded-lg border">
               {data.subscriptions.map((subscription) => (
                  <ProjectTelegramSubscriptionRow
                     key={subscription.id}
                     scope={larkGroupScope(workspaceId)}
                     subscription={subscription}
                     disconnectDescription={t('disconnectDescription')}
                     canManage
                     onRemoved={refreshNotifications}
                  />
               ))}
            </ul>
         )}
         {isPicking && (
            <LarkGroupPickerDialog
               workspaceId={workspaceId}
               scope={larkGroupScope(workspaceId)}
               description={t('connectALarkGroupDescription')}
               onClose={() => setIsPicking(false)}
            />
         )}
      </section>
   );
}
