'use client';

import { useRef, useState } from 'react';
import { Bell, BellOff, RotateCw, TriangleAlert } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
   useTargetGroups,
   useTargetNotifications,
} from '@/hooks/queries/use-target-notifications-query';
import { NO_NOTIFICATIONS, reachedGroups, summarize } from '@/lib/target-reminders';
import type { Target } from '@/services/targets.service';
import { TargetGroupsContent } from './target-groups-sheet';
import { TargetNotificationsDialog } from './target-notifications-dialog';

/** Says where and when the target is announced, and opens its settings. */
export function TargetNotificationsButton({ target }: { target: Target }) {
   const t = useTranslations('targets');
   const tProjects = useTranslations('projects');
   const { orgId } = useParams<{ orgId: string }>();
   const [opened, setOpened] = useState<'settings' | 'groups' | null>(null);
   const buttonRef = useRef<HTMLButtonElement>(null);
   const { data, isPending, refetch } = useTargetNotifications(orgId);
   const { groups, isLarkEnabled, isReady } = useTargetGroups(orgId);

   if (isPending) return <Skeleton className="h-7 w-40" />;
   if (!data) {
      return (
         <Button
            variant="ghost"
            size="xs"
            className="-ml-2 text-muted-foreground"
            onClick={() => void refetch()}
         >
            <RotateCw className="size-4" />
            {t('notificationsNotLoaded')}
         </Button>
      );
   }
   const notifications =
      data.items.find(({ targetId }) => targetId === target.id) ?? NO_NOTIFICATIONS;
   const { groupIds, remindersEnabled, times } = notifications;
   const chosen = groups.filter(({ id }) => groupIds.includes(id));
   const isUnreachable =
      isReady && chosen.length > 0 && reachedGroups(groupIds, groups, isLarkEnabled).length === 0;

   const describe = () => {
      if (groupIds.length === 0) return t('notNotifying');
      const names = chosen.map(
         ({ channel, chatTitle }) =>
            chatTitle || tProjects(channel === 'lark' ? 'larkGroup' : 'telegramGroup')
      );
      // The names are unknown until the groups are loaded.
      return [
         summarize(names) || t('notifications'),
         ...(remindersEnabled ? [summarize(times)] : []),
      ].join(' · ');
   };
   const Icon = groupIds.length > 0 ? Bell : BellOff;

   return (
      <>
         <Button
            ref={buttonRef}
            variant="ghost"
            size="xs"
            className="-ml-2 h-auto min-h-7 max-w-full flex-wrap justify-start py-1 text-left whitespace-normal text-muted-foreground"
            onClick={() => setOpened('settings')}
         >
            <Icon className="size-4" />
            <span className="sr-only">{t('notificationsFor', { name: target.label })}</span>
            <span className="min-w-0 break-words tabular-nums">{describe()}</span>
            {isUnreachable && (
               <span className="flex items-center gap-1 text-destructive-foreground">
                  <TriangleAlert className="size-3.5" />
                  {t('nobodyReached')}
               </span>
            )}
         </Button>
         {opened === 'settings' && (
            <TargetNotificationsDialog
               workspaceId={orgId}
               target={target}
               saved={notifications}
               timezone={data.timezone}
               onConnectGroup={() => setOpened('groups')}
               onClose={() => setOpened(null)}
            />
         )}
         {opened === 'groups' && (
            <Sheet open onOpenChange={(open) => !open && setOpened(null)}>
               <TargetGroupsContent
                  workspaceId={orgId}
                  onCloseAutoFocus={(event) => {
                     event.preventDefault();
                     buttonRef.current?.focus();
                  }}
               />
            </Sheet>
         )}
      </>
   );
}
