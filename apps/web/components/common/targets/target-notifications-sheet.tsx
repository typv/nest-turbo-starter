'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, Send } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'use-intl';
import { ProjectTelegramLinkDialog } from '@/components/common/projects/settings/project-telegram-link-dialog';
import { ProjectTelegramSubscriptionRow } from '@/components/common/projects/settings/project-telegram-subscription-row';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import {
   Sheet,
   SheetContent,
   SheetDescription,
   SheetHeader,
   SheetTitle,
   SheetTrigger,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useTargetReminders } from '@/hooks/queries/use-targets-query';
import {
   telegramIntegrationKey,
   telegramIntegrationService,
   type TelegramScope,
} from '@/services/project-telegram-integration.service';
import { TargetReminderForm } from './target-reminder-form';

function TelegramGroups({ scope }: { scope: TelegramScope }) {
   const t = useTranslations('targets');
   const tProjects = useTranslations('projects');
   const [isLinking, setIsLinking] = useState(false);
   const { data, error, isPending, refetch } = useQuery({
      queryKey: telegramIntegrationKey(scope),
      queryFn: () => telegramIntegrationService.get(scope),
   });

   return (
      <section className="space-y-3">
         <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">{tProjects('telegram')}</h3>
            <Button size="xs" variant="outline" onClick={() => setIsLinking(true)}>
               <Send className="size-4" />
               {tProjects('connectGroup')}
            </Button>
         </div>
         {isPending && <Skeleton className="h-12" />}
         {error && !data && (
            <QueryErrorState
               compact
               subject={tProjects('telegramGroups')}
               error={error}
               onRetry={() => void refetch()}
            />
         )}
         {data?.subscriptions.length === 0 && (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
               {tProjects('noTelegramGroupsConnected')}
            </p>
         )}
         {data && data.subscriptions.length > 0 && (
            <ul className="divide-y divide-border/60 rounded-lg border">
               {data.subscriptions.map((subscription) => (
                  <ProjectTelegramSubscriptionRow
                     key={subscription.id}
                     scope={scope}
                     subscription={subscription}
                     disconnectDescription={t('disconnectDescription')}
                     canManage={data.canManage}
                  />
               ))}
            </ul>
         )}
         <ProjectTelegramLinkDialog
            scope={scope}
            description={t('linkDescription')}
            open={isLinking}
            onOpenChange={setIsLinking}
         />
      </section>
   );
}

function Reminders({ scope }: { scope: TelegramScope }) {
   const t = useTranslations('targets');
   const { data, error, isPending, refetch } = useTargetReminders(scope.id);
   const groups = useQuery({
      queryKey: telegramIntegrationKey(scope),
      queryFn: () => telegramIntegrationService.get(scope),
   });
   const hasNoGroup =
      groups.data !== undefined && !groups.data.subscriptions.some((s) => s.status === 'active');

   return (
      <section className="space-y-3">
         <div className="space-y-1">
            <h3 className="text-sm font-medium">{t('reminders')}</h3>
            <p className="text-sm text-muted-foreground">{t('remindersDescription')}</p>
         </div>
         {isPending && <Skeleton className="h-40" />}
         {error && !data && (
            <QueryErrorState
               compact
               subject={t('reminderSubject')}
               error={error}
               onRetry={() => void refetch()}
            />
         )}
         {data && (
            <TargetReminderForm workspaceId={scope.id} saved={data} hasNoGroup={hasNoGroup} />
         )}
      </section>
   );
}

/** The button that opens the Telegram groups and reminder times of the workspace's targets. */
export function TargetNotificationsSheet() {
   const t = useTranslations('targets');
   const { orgId } = useParams<{ orgId: string }>();
   const scope: TelegramScope = { type: 'workspace', id: orgId };

   return (
      <Sheet>
         <SheetTrigger asChild>
            <Button variant="ghost" size="xs" className="ml-auto">
               <Bell className="size-4" />
               {t('notifications')}
            </Button>
         </SheetTrigger>
         <SheetContent className="w-full overflow-y-auto sm:max-w-md">
            <SheetHeader className="pr-12">
               <SheetTitle>{t('notifications')}</SheetTitle>
               <SheetDescription>{t('notificationsDescription')}</SheetDescription>
            </SheetHeader>
            <div className="space-y-8 px-4 pb-6">
               <TelegramGroups scope={scope} />
               <Reminders scope={scope} />
            </div>
         </SheetContent>
      </Sheet>
   );
}
