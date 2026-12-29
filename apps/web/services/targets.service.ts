import { apiClient } from './api-client';

export interface Target {
   id: string;
   label: string;
   unit: string;
   targetValue: number;
   achieved: number;
   entryCount: number;
   /** YYYY-MM-DD */
   dueDate: string | null;
   overdue: boolean;
   archivedAt: string | null;
   createdAt: string;
}

export interface TargetList {
   workspaceId: string;
   canManage: boolean;
   items: Target[];
}

export interface TargetDetails {
   label: string;
   unit: string;
   targetValue: number;
   dueDate: string | null;
}

export interface TargetEntry {
   id: string;
   amount: number;
   reason: string;
   occurredAt: string;
   createdAt: string;
   actorName: string | null;
}

export interface RecordTargetEntryPayload {
   /** Chosen once per result, so sending it again never counts twice. */
   id: string;
   amount: number;
   reason: string;
   occurredAt: string;
}

export interface TargetReminders {
   enabled: boolean;
   timezone: string;
   /** HH:mm in `timezone` */
   times: string[];
}

const BASE = '/circle/api/targets';

export const targetsService = {
   list(workspaceId: string, archived: boolean): Promise<TargetList> {
      return apiClient<TargetList>(BASE, { params: { workspaceId, archived } });
   },

   create(workspaceId: string, details: TargetDetails): Promise<{ id: string }> {
      return apiClient(BASE, {
         method: 'POST',
         body: JSON.stringify({ workspaceId, ...details }),
      });
   },

   update(
      id: string,
      changes: Partial<TargetDetails & { archived: boolean }>
   ): Promise<{ id: string }> {
      return apiClient(`${BASE}/${id}`, { method: 'PATCH', body: JSON.stringify(changes) });
   },

   listEntries(targetId: string): Promise<{ items: TargetEntry[] }> {
      return apiClient(`${BASE}/${targetId}/entries`);
   },

   record(targetId: string, payload: RecordTargetEntryPayload): Promise<{ id: string }> {
      return apiClient(`${BASE}/${targetId}/entries`, {
         method: 'POST',
         body: JSON.stringify(payload),
      });
   },

   removeEntry(targetId: string, entryId: string): Promise<{ id: string }> {
      return apiClient(`${BASE}/${targetId}/entries/${entryId}`, { method: 'DELETE' });
   },

   getReminders(workspaceId: string): Promise<TargetReminders> {
      return apiClient<TargetReminders>(`${BASE}/reminder-settings`, { params: { workspaceId } });
   },

   saveReminders(workspaceId: string, reminders: TargetReminders): Promise<TargetReminders> {
      return apiClient<TargetReminders>(`${BASE}/reminder-settings`, {
         method: 'PUT',
         params: { workspaceId },
         body: JSON.stringify(reminders),
      });
   },
};
