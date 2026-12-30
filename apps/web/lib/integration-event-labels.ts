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
         'project.server_down',
         'project.server_recovered',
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

const LARK_ERRORS: Record<string, Parameters<Translator<'catalog'>>[0]> = {
   lark_230002: 'larkError.botRemoved',
   lark_230034: 'larkError.botRemoved',
   lark_230018: 'larkError.noRights',
   lark_230035: 'larkError.noRights',
   lark_230027: 'larkError.appPermission',
   lark_230006: 'larkError.appPermission',
   lark_99991672: 'larkError.appPermission',
   lark_230075: 'larkError.encryptedGroup',
   lark_auth: 'larkError.credentials',
};

/** Explains `lastErrorCode` values reported by the Telegram and Lark adapters. */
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
   const larkError = LARK_ERRORS[code];
   if (larkError) return t(larkError);
   return t('telegramError.other', { code });
}
