import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
   cyclesService,
   Cycle,
   CycleCalendarSubscription,
   CycleSettings,
   type CycleSettingsUpdate,
} from '@/services/cycles.service';
import { cycleKeys } from './keys';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

export function useCycles(teamId?: string, options?: { requireTeamId?: boolean }) {
   return useQuery({
      queryKey: cycleKeys.list(teamId),
      queryFn: () => cyclesService.getCycles(teamId),
      enabled: !options?.requireTeamId || Boolean(teamId),
   });
}

export function useCycle(id: string, enabled = true) {
   return useQuery({
      queryKey: cycleKeys.detail(id),
      queryFn: () => cyclesService.getCycleById(id),
      enabled: Boolean(id) && enabled,
   });
}

export function useCycleSettings(teamId: string, enabled = true) {
   return useQuery({
      queryKey: cycleKeys.settings(teamId),
      queryFn: () => cyclesService.getCycleSettings(teamId),
      enabled: Boolean(teamId) && enabled,
   });
}

export function useUpdateCycleSettings() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ teamId, payload }: { teamId: string; payload: CycleSettingsUpdate }) =>
         cyclesService.updateCycleSettings(teamId, payload),
      onSuccess: (_data, { teamId }) => {
         queryClient.invalidateQueries({ queryKey: cycleKeys.settings(teamId) });
         queryClient.invalidateQueries({ queryKey: cycleKeys.list(teamId) });
         queryClient.invalidateQueries({ queryKey: cycleKeys.lists() });
         toast.success(t('cycleSettingsUpdated'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToUpdateCycleSettings'));
      },
   });
}

export function useCycleCalendarSubscription(teamId: string, enabled = true) {
   return useQuery({
      queryKey: cycleKeys.calendarSubscription(teamId),
      queryFn: () => cyclesService.getCalendarSubscription(teamId),
      enabled: Boolean(teamId) && enabled,
   });
}

export function useSubscribeCycleCalendar() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (teamId: string) => cyclesService.subscribeCalendar(teamId),
      onSuccess: (subscription: CycleCalendarSubscription, teamId) => {
         queryClient.setQueryData(cycleKeys.calendarSubscription(teamId), subscription);
         toast.success(t('cycleCalendarSubscriptionCreated'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToCreateCycleCalendar'));
      },
   });
}

export function useUnsubscribeCycleCalendar() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (teamId: string) => cyclesService.unsubscribeCalendar(teamId),
      onSuccess: (subscription: CycleCalendarSubscription, teamId) => {
         queryClient.setQueryData(cycleKeys.calendarSubscription(teamId), subscription);
         toast.success(t('cycleCalendarSubscriptionRevoked'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToRevokeCycleCalendar'));
      },
   });
}

export function useStartCycleToday() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (id: string) => cyclesService.startCycleToday(id),
      onSuccess: (cycle) => {
         queryClient.invalidateQueries({ queryKey: cycleKeys.lists() });
         queryClient.invalidateQueries({ queryKey: cycleKeys.detail(cycle.id) });
         toast.success(t('nameStartedToday', { name: cycle.name }));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToStartCycleToday'));
      },
   });
}

export function useEndCycleToday() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (id: string) => cyclesService.endCycleToday(id),
      onSuccess: (cycle) => {
         queryClient.invalidateQueries({ queryKey: cycleKeys.lists() });
         queryClient.invalidateQueries({ queryKey: cycleKeys.detail(cycle.id) });
         toast.success(t('nameEndsAtTheEnd', { name: cycle.name }));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToEndCycle'));
      },
   });
}

export function useDeleteCycle() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (id: string) => cyclesService.deleteCycle(id),
      onSuccess: (_, id) => {
         queryClient.invalidateQueries({ queryKey: cycleKeys.lists() });
         queryClient.removeQueries({ queryKey: cycleKeys.detail(id) });
         toast.success(t('cycleDeleted'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToDeleteCycle'));
      },
   });
}
