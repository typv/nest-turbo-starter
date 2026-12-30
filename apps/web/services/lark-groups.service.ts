import { ApiError, apiClient } from './api-client';
import type { TelegramScope, TelegramSubscription } from './project-telegram-integration.service';

/** What the groups follow: the targets of a workspace or the servers of a project. */
export type LarkGroupScope = TelegramScope & { channel: 'lark' };

export interface LarkGroups {
   /** Only told for projects; workspace groups are for admins only. */
   canManage?: boolean;
   configured: boolean;
   enabled: boolean;
   subscriptions: TelegramSubscription[];
}

export interface LarkChat {
   chatId: string;
   name: string;
   linked: boolean;
}

const basePath = ({ type, id }: LarkGroupScope) =>
   `/circle/api/${type}s/${encodeURIComponent(id)}/integrations/lark`;

/** Groups are paused and removed with `telegramIntegrationService`. */
export const larkGroupsService = {
   get(scope: LarkGroupScope) {
      return apiClient<LarkGroups>(basePath(scope));
   },

   /** The groups the Lark bot is in. */
   listChats(scope: LarkGroupScope) {
      return apiClient<{ items: LarkChat[] }>(`${basePath(scope)}/chats`);
   },

   link(scope: LarkGroupScope, chatId: string) {
      return apiClient<TelegramSubscription>(basePath(scope), {
         method: 'POST',
         body: JSON.stringify({ chatId }),
      });
   },
};

/** Tells apart the Lark problems an admin can fix, e.g. `lark_missing_scope`. */
export function larkErrorCode(error: unknown): string | null {
   if (!(error instanceof ApiError)) return null;
   const { errorCode } = (error.data ?? {}) as { errorCode?: string };
   return errorCode ?? null;
}
