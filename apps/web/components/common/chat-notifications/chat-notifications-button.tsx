'use client';

import { useRef, useState } from 'react';
import { Bell, BellOff, TriangleAlert } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'use-intl';
import { TargetGroupsContent } from '@/components/common/targets/target-groups-sheet';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useTargetGroups } from '@/hooks/queries/use-target-notifications-query';
import { reachedGroups, summarize } from '@/lib/target-reminders';
import type { TargetNotifications } from '@/services/targets.service';
import { ChatNotificationsDialog, type ChatNotificationsTexts } from './chat-notifications-dialog';

interface ChatNotificationsButtonProps {
   /** Of what the notifications are about. */
   name: string;
   texts: ChatNotificationsTexts;
   notifications: TargetNotifications;
   isSaving: boolean;
   onSave: (notifications: TargetNotifications, onSaved: () => void) => void;
}

/** Says which groups are told and when, and opens the settings. */
export function ChatNotificationsButton({
   name,
   texts,
   notifications,
   isSaving,
   onSave,
}: ChatNotificationsButtonProps) {
   const t = useTranslations('targets');
   const tProjects = useTranslations('projects');
   const { orgId } = useParams<{ orgId: string }>();
   const [opened, setOpened] = useState<'settings' | 'groups' | null>(null);
   const buttonRef = useRef<HTMLButtonElement>(null);
   const { groups, isLarkEnabled, isReady } = useTargetGroups(orgId);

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
         ...(!remindersEnabled && texts.remindersOff ? [t('remindersOff')] : []),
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
            <span className="sr-only">{t('notificationsFor', { name })}</span>
            <span className="min-w-0 break-words tabular-nums">{describe()}</span>
            {isUnreachable && (
               <span className="flex items-center gap-1 text-destructive-foreground">
                  <TriangleAlert className="size-3.5" />
                  {t('nobodyReached')}
               </span>
            )}
         </Button>
         {opened === 'settings' && (
            <ChatNotificationsDialog
               workspaceId={orgId}
               name={name}
               texts={texts}
               saved={notifications}
               isSaving={isSaving}
               onSave={onSave}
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
