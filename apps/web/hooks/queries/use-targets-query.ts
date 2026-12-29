import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';
import { ApiError } from '@/services/api-client';
import {
   type RecordTargetEntryPayload,
   type TargetDetails,
   type TargetReminders,
   targetsService,
} from '@/services/targets.service';
import { targetKeys } from './keys';

export function useTargets(workspaceId: string, archived: boolean, enabled: boolean) {
   return useQuery({
      queryKey: targetKeys.list(workspaceId, archived),
      queryFn: () => targetsService.list(workspaceId, archived),
      // Someone else may have recorded a result.
      staleTime: 0,
      enabled,
   });
}

export function useTargetEntries(targetId: string) {
   return useQuery({
      queryKey: targetKeys.entries(targetId),
      queryFn: () => targetsService.listEntries(targetId),
      staleTime: 0,
   });
}

/** Refreshes lists and histories together, so totals always match the entries shown. */
function useTargetMutation<TInput>(
   mutationFn: (input: TInput) => Promise<unknown>,
   successMessage: (input: TInput) => string
) {
   const t = useTranslations('targets');
   const queryClient = useQueryClient();
   const refresh = () => queryClient.invalidateQueries({ queryKey: targetKeys.all });

   return useMutation({
      mutationFn,
      onSuccess: (_result, input) => {
         toast.success(successMessage(input));
         return refresh();
      },
      onError: (error: Error) => {
         if (isAlreadyRecorded(error)) {
            toast.info(t('alreadyRecorded'));
            return refresh();
         }
         toast.error(error.message || t('couldNotSave'));
      },
   });
}

/** An earlier attempt reached the server although its response was lost. */
export function isAlreadyRecorded(error: Error): boolean {
   return error instanceof ApiError && error.status === 409;
}

export function useCreateTarget(workspaceId: string) {
   const t = useTranslations('targets');
   return useTargetMutation(
      (details: TargetDetails) => targetsService.create(workspaceId, details),
      () => t('targetCreated')
   );
}

export function useUpdateTarget() {
   const t = useTranslations('targets');
   return useTargetMutation(
      ({ id, details }: { id: string; details: TargetDetails }) =>
         targetsService.update(id, details),
      () => t('targetSaved')
   );
}

export function useArchiveTarget() {
   const t = useTranslations('targets');
   return useTargetMutation(
      ({ id, archived }: { id: string; archived: boolean }) =>
         targetsService.update(id, { archived }),
      ({ archived }) => (archived ? t('targetArchived') : t('targetRestored'))
   );
}

export function useRecordTargetEntry(targetId: string) {
   const t = useTranslations('targets');
   return useTargetMutation(
      (payload: RecordTargetEntryPayload) => targetsService.record(targetId, payload),
      () => t('resultRecorded')
   );
}

export function useRemoveTargetEntry(targetId: string) {
   const t = useTranslations('targets');
   return useTargetMutation(
      (entryId: string) => targetsService.removeEntry(targetId, entryId),
      () => t('resultDeleted')
   );
}

export function useTargetReminders(workspaceId: string) {
   return useQuery({
      queryKey: targetKeys.reminders(workspaceId),
      queryFn: () => targetsService.getReminders(workspaceId),
   });
}

export function useSaveTargetReminders(workspaceId: string) {
   const t = useTranslations('targets');
   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (reminders: TargetReminders) =>
         targetsService.saveReminders(workspaceId, reminders),
      onSuccess: (saved) => {
         queryClient.setQueryData(targetKeys.reminders(workspaceId), saved);
         toast.success(t('remindersSaved'));
      },
      onError: (error: Error) => toast.error(error.message || t('couldNotSave')),
   });
}
