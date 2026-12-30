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
   /** False while the server follows the alert settings of the project. */
   hasOwnAlerts: boolean;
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

export interface MonitorAlertsInput {
   mentionMemberIds: string[];
   /** Everyone in the group; only Lark can. */
   mentionAll: boolean;
}

export interface MonitorAlerts extends MonitorAlertsInput {
   canManage: boolean;
   /** Only for one server: false while it follows the project. */
   isOwn?: boolean;
   /** Everyone who can be chosen, or only the chosen for people who cannot change it. */
   people: { id: string; name: string; hasLark: boolean; hasTelegram: boolean }[];
   /** How many groups are told when a server goes down. */
   groups: { lark: number; telegram: number };
}

export interface MonitorDetails {
   name: string;
   url: string;
}

const basePath = (projectId: string) =>
   `/circle/api/projects/${encodeURIComponent(projectId)}/monitors`;

const alertsPath = (projectId: string, monitorId?: string) =>
   monitorId ? `${basePath(projectId)}/${monitorId}/alerts` : `${basePath(projectId)}/alerts`;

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

   /** Of the project, or of one of its servers. */
   getAlerts(projectId: string, monitorId?: string) {
      return apiClient<MonitorAlerts>(alertsPath(projectId, monitorId));
   },

   /** `null` lets a server follow the project again. */
   saveAlerts(projectId: string, monitorId: string | undefined, input: MonitorAlertsInput | null) {
      return apiClient<MonitorAlerts>(
         alertsPath(projectId, monitorId),
         input ? { method: 'PUT', body: JSON.stringify(input) } : { method: 'DELETE' }
      );
   },

   remove(projectId: string, id: string) {
      return apiClient<{ success: boolean }>(`${basePath(projectId)}/${id}`, {
         method: 'DELETE',
      });
   },
};
