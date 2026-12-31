import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';
import type { TargetGroup } from '@/lib/target-reminders';
import { type LarkGroupScope, larkGroupsService } from '@/services/lark-groups.service';
import { larkIntegrationService } from '@/services/lark-integration.service';
import {
   telegramIntegrationKey,
   telegramIntegrationService,
} from '@/services/project-telegram-integration.service';
import {
   type TargetNotifications,
   type TargetNotificationsList,
   targetsService,
} from '@/services/targets.service';
import { larkKeys, recurringTaskKeys, targetKeys } from './keys';

/** Whom each target of the workspace tells, and when; only for owners and admins. */
export function useTargetNotifications(workspaceId: string) {
   return useQuery({
      queryKey: targetKeys.notifications(workspaceId),
      queryFn: () => targetsService.listNotifications(workspaceId),
      staleTime: 0,
   });
}

/** Also refreshes the recurring tasks, which can be linked to the same groups. */
export function useRefreshTargetNotifications(workspaceId: string) {
   const queryClient = useQueryClient();
   return () =>
      Promise.all([
         queryClient.invalidateQueries({ queryKey: targetKeys.notifications(workspaceId) }),
         queryClient.invalidateQueries({ queryKey: recurringTaskKeys.all }),
      ]);
}

export function useSaveTargetNotifications(workspaceId: string, targetId: string) {
   const t = useTranslations('targets');
   const refresh = useRefreshTargetNotifications(workspaceId);
   return useMutation({
      mutationFn: (notifications: TargetNotifications) =>
         targetsService.saveNotifications(targetId, notifications),
      onSuccess: () => {
         toast.success(t('notificationsSaved'));
         return refresh();
      },
      onError: (error: Error) => toast.error(error.message || t('couldNotSave')),
   });
}

export function useSaveTargetTimezone(workspaceId: string) {
   const t = useTranslations('targets');
   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (timezone: string) => targetsService.saveTimezone(workspaceId, timezone),
      onSuccess: ({ timezone }) => {
         queryClient.setQueryData<TargetNotificationsList>(
            targetKeys.notifications(workspaceId),
            (list) => list && { ...list, timezone }
         );
         toast.success(t('timeZoneSaved'));
         // Whether a target or a recurring task is overdue depends on the time zone.
         return Promise.all([
            queryClient.invalidateQueries({ queryKey: targetKeys.all }),
            queryClient.invalidateQueries({ queryKey: recurringTaskKeys.all }),
         ]);
      },
      onError: (error: Error) => toast.error(error.message || t('couldNotSave')),
   });
}

export const larkGroupScope = (workspaceId: string) =>
   ({ type: 'workspace', id: workspaceId, channel: 'lark' }) as const;

export function useTelegramGroups(workspaceId: string) {
   const scope = { type: 'workspace', id: workspaceId } as const;
   return useQuery({
      queryKey: telegramIntegrationKey(scope),
      queryFn: () => telegramIntegrationService.get(scope),
      staleTime: 0,
   });
}

export function useLarkGroups(scope: LarkGroupScope) {
   return useQuery({
      queryKey: telegramIntegrationKey(scope),
      queryFn: () => larkGroupsService.get(scope),
      staleTime: 0,
   });
}

/** The linked groups of both channels. */
export function useTargetGroups(workspaceId: string) {
   const telegram = useTelegramGroups(workspaceId);
   const lark = useLarkGroups(larkGroupScope(workspaceId));
   const groups: TargetGroup[] = [
      ...(lark.data?.subscriptions ?? []).map((group) => ({ ...group, channel: 'lark' as const })),
      ...(telegram.data?.subscriptions ?? []).map((group) => ({
         ...group,
         channel: 'telegram' as const,
      })),
   ];
   return {
      groups,
      isLarkEnabled: Boolean(lark.data?.configured && lark.data.enabled),
      /** Saving notifications before this would drop the groups of the missing channel. */
      isReady: telegram.isSuccess && lark.isSuccess,
      isError: telegram.isError || lark.isError,
      retry: () => {
         if (telegram.isError) void telegram.refetch();
         if (lark.isError) void lark.refetch();
      },
   };
}

/** The groups the Lark bot is in, always read again from Lark. */
export function useLarkChats(scope: LarkGroupScope) {
   return useQuery({
      queryKey: larkKeys.chats(scope.type, scope.id),
      queryFn: () => larkGroupsService.listChats(scope),
      staleTime: 0,
      gcTime: 0,
      retry: false,
   });
}

export function useLinkLarkGroup(scope: LarkGroupScope) {
   const t = useTranslations('projects');
   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (chatId: string) => larkGroupsService.link(scope, chatId),
      onSuccess: ({ chatTitle }) => {
         toast.success(t('telegramConnected', { name: chatTitle ?? t('larkGroup') }));
         return queryClient.invalidateQueries({ queryKey: telegramIntegrationKey(scope) });
      },
      onError: (error: Error) => toast.error(error.message || t('couldNotConnectTheGroup')),
   });
}

/** Workspace members with their Lark `open_id`. */
export function useLarkMembers(workspaceId: string) {
   return useQuery({
      queryKey: larkKeys.settings(workspaceId),
      queryFn: () => larkIntegrationService.get(workspaceId),
      select: ({ members }) => members,
      staleTime: 0,
   });
}
