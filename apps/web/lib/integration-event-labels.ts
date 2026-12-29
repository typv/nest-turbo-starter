import type { Translator } from '@/i18n/types';

/** Integration event types, grouped for the filter editor. Labels are in the `catalog` messages. */
export const INTEGRATION_EVENT_GROUPS = [
   {
      id: 'project',
      events: [
         'project.updated',
         'project.health_update',
         'project.milestone_added',
         'project.milestone_updated',
         'project.milestone_deleted',
         'project.milestone_toggled',
         'project.deleted',
      ],
   },
   {
      id: 'issue',
      events: [
         'issue.created',
         'issue.status_changed',
         'issue.assigned',
         'issue.commented',
         'issue.priority_changed',
         'issue.title_changed',
         'issue.description_changed',
         'issue.estimate_changed',
      ],
   },
] as const;

/** Explains `lastErrorCode` values reported by the Telegram adapter. */
export function describeTelegramError(
   code: string | null,
   t: Translator<'catalog'>
): string | null {
   if (!code) return null;
   if (code === 'bot_removed' || code === 'telegram_403') {
      return t('telegramError.botRemoved');
   }
   if (code === 'telegram_no_rights') {
      return t('telegramError.noRights');
   }
   if (code === 'telegram_chat_not_found') {
      return t('telegramError.chatNotFound');
   }
   return t('telegramError.other', { code });
}
