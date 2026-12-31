'use client';

import { RotateCw } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'use-intl';
import { ChatNotificationsButton } from '@/components/common/chat-notifications/chat-notifications-button';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
   useSaveTargetNotifications,
   useTargetNotifications,
} from '@/hooks/queries/use-target-notifications-query';
import { NO_NOTIFICATIONS } from '@/lib/target-reminders';
import type { Target } from '@/services/targets.service';

/** Says where and when the target is announced, and opens its settings. */
export function TargetNotificationsButton({ target }: { target: Target }) {
   const t = useTranslations('targets');
   const { orgId } = useParams<{ orgId: string }>();
   const { data, isPending, refetch } = useTargetNotifications(orgId);
   const save = useSaveTargetNotifications(orgId, target.id);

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
   return (
      <ChatNotificationsButton
         name={target.label}
         texts={{
            description: t('notificationsDescription'),
            noGroupChosen: t('noGroupChosen'),
            reminders: t('dailyReminders'),
            remindersHint: t('dailyRemindersHint', { timezone: data.timezone }),
         }}
         notifications={
            data.items.find(({ targetId }) => targetId === target.id) ?? NO_NOTIFICATIONS
         }
         isSaving={save.isPending}
         onSave={(notifications, onSuccess) => save.mutate(notifications, { onSuccess })}
      />
   );
}
