'use client';

import { useTranslations } from 'use-intl';
import { ChatNotificationsButton } from '@/components/common/chat-notifications/chat-notifications-button';
import { useSaveRecurringNotifications } from '@/hooks/queries/use-recurring-tasks-query';
import type { RecurringTask } from '@/services/recurring-tasks.service';
import type { TargetNotifications } from '@/services/targets.service';

interface RecurringNotificationsProps {
   task: RecurringTask;
   notifications: TargetNotifications;
   timezone: string;
}

/** Says which groups are reminded of the task and when, and opens the settings. */
export function RecurringNotifications({
   task,
   notifications,
   timezone,
}: RecurringNotificationsProps) {
   const t = useTranslations('recurringTasks');
   const save = useSaveRecurringNotifications(task.id);
   const hint = task.frequency === 'daily' ? 'remindersHintDaily' : 'remindersHint';

   return (
      <ChatNotificationsButton
         name={task.name}
         texts={{
            description: t('notificationsDescription'),
            noGroupChosen: t('noGroupChosen'),
            reminders: t('reminders'),
            remindersHint: t(hint, { timezone }),
            remindersOff: t('remindersOff'),
         }}
         notifications={{
            ...notifications,
            // Reminders are all a group is chosen for, so the first one turns them on.
            remindersEnabled: notifications.remindersEnabled || notifications.groupIds.length === 0,
         }}
         isSaving={save.isPending}
         onSave={(input, onSuccess) => save.mutate(input, { onSuccess })}
      />
   );
}
