'use client';

import { useId, useState } from 'react';
import { Send, UsersRound } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'use-intl';
import { ProjectTelegramLinkDialog } from '@/components/common/projects/settings/project-telegram-link-dialog';
import { ProjectTelegramSubscriptionRow } from '@/components/common/projects/settings/project-telegram-subscription-row';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
   Sheet,
   SheetContent,
   SheetDescription,
   SheetHeader,
   SheetTitle,
   SheetTrigger,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
   useRefreshTargetNotifications,
   useSaveTargetTimezone,
   useTargetNotifications,
   useTelegramGroups,
} from '@/hooks/queries/use-target-notifications-query';
import type { TelegramScope } from '@/services/project-telegram-integration.service';
import { LarkGroups } from './lark-groups';
import { TimeZoneSelect } from './time-zone-select';

function TelegramGroups({ workspaceId }: { workspaceId: string }) {
   const t = useTranslations('targets');
   const tProjects = useTranslations('projects');
   const headingId = useId();
   const scope: TelegramScope = { type: 'workspace', id: workspaceId };
   const [isLinking, setIsLinking] = useState(false);
   const refreshNotifications = useRefreshTargetNotifications(workspaceId);
   const { data, error, isPending, refetch } = useTelegramGroups(workspaceId);

   return (
      <section aria-labelledby={headingId} className="space-y-3">
         <div className="flex items-center justify-between gap-2">
            <h3 id={headingId} className="text-sm font-medium">
               {tProjects('telegram')}
            </h3>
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
                     onRemoved={refreshNotifications}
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

function TimeZone({ workspaceId }: { workspaceId: string }) {
   const t = useTranslations('targets');
   const { data, error, isPending, refetch } = useTargetNotifications(workspaceId);
   const save = useSaveTargetTimezone(workspaceId);

   if (isPending) return <Skeleton className="h-16" />;
   if (!data) {
      return (
         <QueryErrorState
            compact
            subject={t('timeZoneSubject')}
            error={error}
            onRetry={() => void refetch()}
         />
      );
   }
   return (
      <section className="space-y-2">
         <Label htmlFor="reminders-time-zone">{t('timeZone')}</Label>
         <TimeZoneSelect
            id="reminders-time-zone"
            value={save.isPending ? save.variables : data.timezone}
            onChange={(timezone) => {
               if (timezone !== data.timezone) save.mutate(timezone);
            }}
            disabled={save.isPending}
         />
         <p className="text-sm text-muted-foreground">{t('timeZoneDescription')}</p>
      </section>
   );
}

interface TargetGroupsContentProps {
   workspaceId: string;
   onCloseAutoFocus?: (event: Event) => void;
}

/** What all targets share: the linked groups and the time zone. */
export function TargetGroupsContent({ workspaceId, onCloseAutoFocus }: TargetGroupsContentProps) {
   const t = useTranslations('targets');

   return (
      <SheetContent
         className="w-full overflow-y-auto sm:max-w-md"
         onCloseAutoFocus={onCloseAutoFocus}
      >
         <SheetHeader className="pr-12">
            <SheetTitle>{t('chatGroups')}</SheetTitle>
            <SheetDescription>{t('chatGroupsDescription')}</SheetDescription>
         </SheetHeader>
         <div className="space-y-8 px-4 pb-6">
            <TelegramGroups workspaceId={workspaceId} />
            <LarkGroups workspaceId={workspaceId} />
            <TimeZone workspaceId={workspaceId} />
         </div>
      </SheetContent>
   );
}

/** The button in the page header that opens the linked groups. */
export function TargetGroupsSheet() {
   const t = useTranslations('targets');
   const { orgId } = useParams<{ orgId: string }>();

   return (
      <Sheet>
         <SheetTrigger asChild>
            <Button variant="ghost" size="xs" className="ml-auto">
               <UsersRound className="size-4" />
               {t('chatGroups')}
            </Button>
         </SheetTrigger>
         <TargetGroupsContent workspaceId={orgId} />
      </Sheet>
   );
}
