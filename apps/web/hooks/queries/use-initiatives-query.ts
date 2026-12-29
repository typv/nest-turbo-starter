import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
   initiativesService,
   InitiativeMutationPayload,
   InitiativeUpdatePatchPayload,
   InitiativeUpdatePayload,
   InitiativeUpdateReactionPayload,
} from '@/services/initiatives.service';
import { initiativeKeys } from './keys';
import { toast } from 'sonner';
import { useParams } from 'next/navigation';
import { useWorkspaces } from './use-workspaces-query';
import { useTranslations } from 'use-intl';

export function useInitiatives(workspaceId?: string) {
   const { orgId } = useParams<{ orgId?: string }>();
   const { data: workspaces = [], isFetched: workspacesFetched } = useWorkspaces();
   const resolvedWorkspaceId =
      workspaceId ||
      workspaces.find((workspace) => workspace.slug === orgId || workspace.id === orgId)?.id;
   const hasRouteWorkspace = Boolean(workspaceId || orgId);
   return useQuery({
      queryKey: initiativeKeys.list(resolvedWorkspaceId),
      queryFn: () => initiativesService.getInitiatives(resolvedWorkspaceId),
      enabled: !hasRouteWorkspace || (workspacesFetched && Boolean(resolvedWorkspaceId)),
   });
}

export function useInitiative(id: string, enabled = true) {
   return useQuery({
      queryKey: initiativeKeys.detail(id),
      queryFn: () => initiativesService.getInitiativeById(id),
      enabled: Boolean(id) && enabled,
   });
}

export function useCreateInitiative() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (payload: InitiativeMutationPayload) =>
         initiativesService.createInitiative(payload),
      onSuccess: (newInit) => {
         queryClient.invalidateQueries({ queryKey: initiativeKeys.lists() });
         toast.success(t('initiativeNameCreated', { name: newInit.name }));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToCreateInitiative'));
      },
   });
}

export function useUpdateInitiative() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: InitiativeMutationPayload }) =>
         initiativesService.updateInitiative(id, payload),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: initiativeKeys.lists() });
         queryClient.invalidateQueries({ queryKey: initiativeKeys.detail(updated.id) });
         toast.success(t('initiativeUpdated'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToUpdateInitiative'));
      },
   });
}

export function useReplaceInitiativeParents() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ id, parentInitiativeIds }: { id: string; parentInitiativeIds: string[] }) =>
         initiativesService.replaceInitiativeParents(id, parentInitiativeIds),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: initiativeKeys.lists() });
         queryClient.invalidateQueries({ queryKey: initiativeKeys.details() });
         queryClient.setQueryData(initiativeKeys.detail(updated.id), updated);
         toast.success(t('initiativeHierarchyUpdated'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToUpdateInitiativeHierarchy'));
      },
   });
}

export function useDeleteInitiative() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (id: string) => initiativesService.deleteInitiative(id),
      onSuccess: (_, id) => {
         queryClient.invalidateQueries({ queryKey: initiativeKeys.lists() });
         queryClient.removeQueries({ queryKey: initiativeKeys.detail(id) });
         toast.success(t('initiativeDeleted'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToDeleteInitiative'));
      },
   });
}

export function usePostInitiativeUpdate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: InitiativeUpdatePayload }) =>
         initiativesService.postInitiativeUpdate(id, payload),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: initiativeKeys.lists() });
         queryClient.setQueryData(initiativeKeys.detail(updated.id), updated);
         toast.success(t('initiativeUpdatePosted'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToPostInitiativeUpdate')),
   });
}

export function useUpdateInitiativeUpdate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: ({
         initiativeId,
         updateId,
         payload,
      }: {
         initiativeId: string;
         updateId: string;
         payload: InitiativeUpdatePatchPayload;
      }) => initiativesService.updateInitiativeUpdate(initiativeId, updateId, payload),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: initiativeKeys.lists() });
         queryClient.setQueryData(initiativeKeys.detail(updated.id), updated);
         toast.success(t('initiativeUpdateEdited'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToEditInitiativeUpdate')),
   });
}

export function useDeleteInitiativeUpdate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: ({ initiativeId, updateId }: { initiativeId: string; updateId: string }) =>
         initiativesService.deleteInitiativeUpdate(initiativeId, updateId),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: initiativeKeys.lists() });
         queryClient.setQueryData(initiativeKeys.detail(updated.id), updated);
         toast.success(t('initiativeUpdateDeleted'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToDeleteInitiativeUpdate')),
   });
}

function useInitiativeUpdateReactionMutation(
   mutationFn: (args: {
      initiativeId: string;
      updateId: string;
      payload: InitiativeUpdateReactionPayload;
   }) => Promise<import('@/services/initiatives.service').Initiative>
) {
   const tCommon = useTranslations('common');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn,
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: initiativeKeys.lists() });
         queryClient.setQueryData(initiativeKeys.detail(updated.id), updated);
      },
      onError: (error: Error) => toast.error(error.message || tCommon('failedToUpdateReaction')),
   });
}

export function useAddInitiativeUpdateReaction() {
   return useInitiativeUpdateReactionMutation(({ initiativeId, updateId, payload }) =>
      initiativesService.addInitiativeUpdateReaction(initiativeId, updateId, payload)
   );
}

export function useRemoveInitiativeUpdateReaction() {
   const tCommon = useTranslations('common');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: ({
         initiativeId,
         updateId,
         emoji,
      }: {
         initiativeId: string;
         updateId: string;
         emoji: string;
      }) => initiativesService.removeInitiativeUpdateReaction(initiativeId, updateId, emoji),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: initiativeKeys.lists() });
         queryClient.setQueryData(initiativeKeys.detail(updated.id), updated);
      },
      onError: (error: Error) => toast.error(error.message || tCommon('failedToUpdateReaction')),
   });
}
