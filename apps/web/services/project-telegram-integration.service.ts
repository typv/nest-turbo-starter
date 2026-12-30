import { apiClient } from './api-client';

export type TelegramSubscriptionStatus = 'active' | 'needs_config' | 'disabled';

export interface TelegramSubscription {
   id: string;
   chatTitle: string | null;
   status: TelegramSubscriptionStatus;
   eventFilter: string[];
   lastErrorCode: string | null;
   createdAt: string;
   updatedAt: string;
}

export interface TelegramIntegration {
   canManage: boolean;
   botUsername: string | null;
   /** Only when the events can be chosen per group. */
   eventTypes?: string[];
   defaultEventFilter?: string[];
   subscriptions: TelegramSubscription[];
}

export interface TelegramLinkCode {
   code: string;
   expiresAt: string;
   botUsername: string | null;
   command: string;
}

export interface UpdateTelegramSubscriptionPayload {
   eventFilter?: string[];
   status?: 'active' | 'disabled';
}

/** What the groups follow: a project's activity or a workspace's targets. */
export interface TelegramScope {
   type: 'project' | 'workspace';
   /** Workspaces also accept their slug. */
   id: string;
   /** Telegram unless told otherwise; Lark groups are updated and removed the same way. */
   channel?: 'lark';
}

const basePath = ({ type, id, channel }: TelegramScope) =>
   `/circle/api/${type}s/${encodeURIComponent(id)}/integrations/${channel ?? 'telegram'}`;

export const telegramIntegrationService = {
   get(scope: TelegramScope) {
      return apiClient<TelegramIntegration>(basePath(scope));
   },

   createLinkCode(scope: TelegramScope) {
      return apiClient<TelegramLinkCode>(`${basePath(scope)}/link-codes`, {
         method: 'POST',
      });
   },

   update(
      scope: TelegramScope,
      subscriptionId: string,
      payload: UpdateTelegramSubscriptionPayload
   ) {
      return apiClient<TelegramSubscription>(
         `${basePath(scope)}/${encodeURIComponent(subscriptionId)}`,
         { method: 'PATCH', body: JSON.stringify(payload) }
      );
   },

   remove(scope: TelegramScope, subscriptionId: string) {
      return apiClient<{ success: boolean }>(
         `${basePath(scope)}/${encodeURIComponent(subscriptionId)}`,
         { method: 'DELETE' }
      );
   },
};

export const telegramIntegrationKey = (scope: TelegramScope) =>
   [
      scope.channel === 'lark' ? 'lark-groups' : 'telegram-integration',
      scope.type,
      scope.id,
   ] as const;
