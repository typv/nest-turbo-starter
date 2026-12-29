import { apiClient } from './api-client';

export interface LarkMemberMapping {
   id: string;
   name: string;
   email: string;
   openId: string;
}

export interface LarkIntegrationSettings {
   configured: boolean;
   enabled: boolean;
   appId: string;
   domain: string;
   groupChatId: string;
   appSecretConfigured: boolean;
   /** Whether the bot answers with the AI provider; absent means off. */
   agentEnabled?: boolean;
   /** Team that receives issues created from Lark; empty when not chosen. */
   defaultTeamId: string;
   teams: Array<{ id: string; name: string }>;
   members: LarkMemberMapping[];
   pendingDeliveries: number;
   needsConfiguration: number;
   failedDeliveries: number;
}

export interface LarkChatMessage {
   id: string;
   msgType: string;
   senderId: string;
   senderType: string;
   /** epoch milliseconds as returned by Lark */
   createTime: number;
   text: string;
}

export interface LarkChatMessagesResponse {
   chatId: string;
   hasMore: boolean;
   messages: LarkChatMessage[];
}

export interface UpdateLarkIntegrationPayload {
   appId: string;
   appSecret?: string;
   domain: string;
   groupChatId: string;
   enabled: boolean;
   agentEnabled: boolean;
   defaultTeamId: string;
   memberMappings: Array<{ memberId: string; openId: string }>;
}

export const larkIntegrationService = {
   get(workspaceId: string) {
      return apiClient<LarkIntegrationSettings>(
         `/circle/api/workspaces/${workspaceId}/lark-integration`
      );
   },

   update(workspaceId: string, payload: UpdateLarkIntegrationPayload) {
      return apiClient<LarkIntegrationSettings>(
         `/circle/api/workspaces/${workspaceId}/lark-integration`,
         { method: 'PUT', body: JSON.stringify(payload) }
      );
   },

   /** Recent messages of the configured Lark group — newest last. */
   listMessages(workspaceId: string, options: { hours?: number } = {}) {
      const endTime = Math.floor(Date.now() / 1000);
      const startTime = endTime - (options.hours ?? 72) * 3600;
      return apiClient<LarkChatMessagesResponse>(
         `/circle/api/workspaces/${workspaceId}/lark-integration/messages?startTime=${startTime}&endTime=${endTime}`
      );
   },
};
