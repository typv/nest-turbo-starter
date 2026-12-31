import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';
import {
   type RecurringFrequency,
   type RecurringTaskDetails,
   recurringTasksService,
} from '@/services/recurring-tasks.service';
import type { TargetNotifications } from '@/services/targets.service';
import { recurringTaskKeys } from './keys';

export function useRecurringTasks(workspaceId: string, enabled: boolean) {
   return useQuery({
      queryKey: recurringTaskKeys.list(workspaceId),
      queryFn: () => recurringTasksService.list(workspaceId),
      // Someone else may have done a task, or a new day may have started.
      staleTime: 0,
      enabled,
   });
}

export function useRecurringTaskHistory(taskId: string) {
   return useInfiniteQuery({
      queryKey: recurringTaskKeys.history(taskId),
      queryFn: ({ pageParam }) => recurringTasksService.history(taskId, pageParam),
      initialPageParam: null as string | null,
      getNextPageParam: (page) => page.nextBefore,
      staleTime: 0,
   });
}

/** Stays pending until the lists and histories are read again. */
function useRecurringTaskMutation<TInput>(
   mutationFn: (input: TInput) => Promise<unknown>,
   successMessage?: string
) {
   const t = useTranslations('recurringTasks');
   const queryClient = useQueryClient();
   return useMutation({
      mutationFn,
      onSuccess: () => {
         if (successMessage) toast.success(successMessage);
         return queryClient.invalidateQueries({ queryKey: recurringTaskKeys.all });
      },
      onError: (error: Error) => toast.error(error.message || t('couldNotSave')),
   });
}

export function useSetPeriodDone(taskId: string, period: string) {
   return useRecurringTaskMutation((done: boolean) =>
      recurringTasksService.setDone(taskId, period, done)
   );
}

export function useCreateRecurringTask(workspaceId: string) {
   const t = useTranslations('recurringTasks');
   return useRecurringTaskMutation(
      (details: RecurringTaskDetails & { frequency: RecurringFrequency }) =>
         recurringTasksService.create(workspaceId, details),
      t('taskCreated')
   );
}

export function useUpdateRecurringTask(taskId: string) {
   const t = useTranslations('recurringTasks');
   return useRecurringTaskMutation(
      (details: RecurringTaskDetails) => recurringTasksService.update(taskId, details),
      t('taskSaved')
   );
}

export function useRemoveRecurringTask() {
   const t = useTranslations('recurringTasks');
   return useRecurringTaskMutation(recurringTasksService.remove, t('taskDeleted'));
}

export function useSaveRecurringNotifications(taskId: string) {
   const t = useTranslations('targets');
   return useRecurringTaskMutation(
      (notifications: TargetNotifications) =>
         recurringTasksService.saveNotifications(taskId, notifications),
      t('notificationsSaved')
   );
}
