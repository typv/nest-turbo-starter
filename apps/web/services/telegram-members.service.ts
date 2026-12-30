import { apiClient } from './api-client';

export interface TelegramMember {
   id: string;
   name: string;
   email: string;
   /** Without the "@"; empty when not known. */
   username: string;
}

const basePath = (workspaceId: string) =>
   `/circle/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/telegram/members`;

export const telegramMembersService = {
   list(workspaceId: string) {
      return apiClient<{ members: TelegramMember[] }>(basePath(workspaceId));
   },

   save(workspaceId: string, members: { memberId: string; username: string }[]) {
      return apiClient<{ members: TelegramMember[] }>(basePath(workspaceId), {
         method: 'PUT',
         body: JSON.stringify({ members }),
      });
   },
};
