import { apiClient } from './api-client';
import type { TargetNotifications } from './targets.service';

export type RecurringFrequency = 'daily' | 'monthly' | 'yearly';

/** One day, month or year of a task, as the server sees it in the time zone of the workspace. */
export interface RecurringPeriod {
   /** "YYYY-MM-DD", "YYYY-MM" or "YYYY". */
   period: string;
   /** YYYY-MM-DD */
   dueDate: string;
   done: boolean;
   overdue: boolean;
   completedBy: { id: string; name: string } | null;
   completedAt: string | null;
}

export interface RecurringTask {
   id: string;
   name: string;
   note: string | null;
   frequency: RecurringFrequency;
   /** 1-12; yearly tasks only. */
   dueMonth: number | null;
   /** 1-31; monthly and yearly tasks only. */
   dueDay: number | null;
   current: RecurringPeriod;
   /** The next period, once its reminders have started. */
   upcoming: RecurringPeriod | null;
   /** Earlier periods that were left undone, newest first. */
   missed: RecurringPeriod[];
   /** Null for those who cannot change them. */
   notifications: TargetNotifications | null;
}

export interface RecurringTaskList {
   workspaceId: string;
   canManage: boolean;
   timezone: string;
   items: RecurringTask[];
}

export interface RecurringTaskDetails {
   name: string;
   note: string | null;
   dueMonth: number | null;
   dueDay: number | null;
}

export interface RecurringHistoryPage {
   items: RecurringPeriod[];
   nextBefore: string | null;
}

const BASE = '/circle/api/recurring-tasks';

export const recurringTasksService = {
   list(workspaceId: string): Promise<RecurringTaskList> {
      return apiClient<RecurringTaskList>(BASE, { params: { workspaceId } });
   },

   create(
      workspaceId: string,
      details: RecurringTaskDetails & { frequency: RecurringFrequency }
   ): Promise<{ id: string }> {
      return apiClient(BASE, {
         method: 'POST',
         body: JSON.stringify({ workspaceId, ...details }),
      });
   },

   update(id: string, details: RecurringTaskDetails): Promise<{ id: string }> {
      return apiClient(`${BASE}/${id}`, { method: 'PATCH', body: JSON.stringify(details) });
   },

   remove(id: string): Promise<{ id: string }> {
      return apiClient(`${BASE}/${id}`, { method: 'DELETE' });
   },

   setDone(id: string, period: string, done: boolean): Promise<{ period: string }> {
      return apiClient(`${BASE}/${id}/periods/${period}`, { method: done ? 'PUT' : 'DELETE' });
   },

   history(id: string, before: string | null): Promise<RecurringHistoryPage> {
      return apiClient<RecurringHistoryPage>(`${BASE}/${id}/history`, {
         params: before ? { before } : {},
      });
   },

   saveNotifications(id: string, notifications: TargetNotifications): Promise<unknown> {
      return apiClient(`${BASE}/${id}/notifications`, {
         method: 'PUT',
         body: JSON.stringify(notifications),
      });
   },
};
