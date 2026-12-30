import { apiClient } from './api-client';

export type MonitorStatus = 'pending' | 'up' | 'down';

export interface MonitorIncident {
   id: string;
   startedAt: string;
   /** Null while the server is still down. */
   endedAt: string | null;
   errorCode: string;
}

export interface Monitor {
   id: string;
   name: string;
   host: string;
   /** Null for people who cannot manage the project: it may contain a token. */
   url: string | null;
   enabled: boolean;
   status: MonitorStatus;
   lastCheckedAt: string | null;
   lastErrorCode: string | null;
   /** Percentages; null when there were no checks in that time. */
   uptime: { day: number | null; week: number | null; month: number | null };
   /** The latest outages, newest first. */
   incidents: MonitorIncident[];
}

export interface MonitorList {
   canManage: boolean;
   items: Monitor[];
}

export interface ProjectMonitors extends MonitorList {
   id: string;
   name: string;
}

export interface MonitorDetails {
   name: string;
   url: string;
}

const basePath = (projectId: string) =>
   `/circle/api/projects/${encodeURIComponent(projectId)}/monitors`;

export const monitorsService = {
   /** Every project of the workspace, also those without servers. */
   listWorkspace(workspaceId: string) {
      return apiClient<ProjectMonitors[]>('/circle/api/monitors', { params: { workspaceId } });
   },

   list(projectId: string) {
      return apiClient<MonitorList>(basePath(projectId));
   },

   create(projectId: string, details: MonitorDetails) {
      return apiClient<Monitor>(basePath(projectId), {
         method: 'POST',
         body: JSON.stringify(details),
      });
   },

   update(projectId: string, id: string, changes: Partial<MonitorDetails> & { enabled?: boolean }) {
      return apiClient<Monitor>(`${basePath(projectId)}/${id}`, {
         method: 'PATCH',
         body: JSON.stringify(changes),
      });
   },

   remove(projectId: string, id: string) {
      return apiClient<{ success: boolean }>(`${basePath(projectId)}/${id}`, {
         method: 'DELETE',
      });
   },
};
