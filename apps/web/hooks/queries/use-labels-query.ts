import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { labelsService, LabelGroup, LabelItem } from '@/services/labels.service';
import { labelKeys } from './keys';
import { toast } from 'sonner';
import { useParams } from 'next/navigation';
import { useWorkspaces } from './use-workspaces-query';
import { useTranslations } from 'use-intl';

export function useLabels(
   scope: 'issue' | 'project' = 'issue',
   teamId?: string,
   includeArchived = false
) {
   const { orgId } = useParams<{ orgId?: string }>();
   const { data: workspaces = [], isFetched: workspacesFetched } = useWorkspaces();
   const workspaceId = workspaces.find(
      (workspace) => workspace.slug === orgId || workspace.id === orgId
   )?.id;
   return useQuery({
      queryKey: [
         ...labelKeys.list(scope, workspaceId, teamId),
         includeArchived ? 'with-archived' : 'active',
      ],
      queryFn: () => labelsService.getLabels(scope, workspaceId, teamId, includeArchived),
      enabled: workspacesFetched && Boolean(workspaceId),
   });
}

export function useLabelGroups(scope: 'issue' | 'project' = 'issue') {
   const { orgId } = useParams<{ orgId?: string }>();
   const { data: workspaces = [], isFetched: workspacesFetched } = useWorkspaces();
   const workspaceId = workspaces.find(
      (workspace) => workspace.slug === orgId || workspace.id === orgId
   )?.id;
   return useQuery({
      queryKey: [...labelKeys.lists(), 'groups', scope, workspaceId],
      queryFn: () => labelsService.getLabelGroups(scope, workspaceId),
      enabled: workspacesFetched && Boolean(workspaceId),
   });
}

export function useCreateLabelGroup() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (payload: Partial<LabelGroup>) => labelsService.createLabelGroup(payload),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: labelKeys.lists() });
         toast.success(t('labelGroupCreated'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToCreateLabelGroup')),
   });
}

export function useUpdateLabelGroup() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<LabelGroup> }) =>
         labelsService.updateLabelGroup(id, payload),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: labelKeys.lists() });
         toast.success(t('labelGroupUpdated'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToUpdateLabelGroup')),
   });
}

export function useDeleteLabelGroup() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (id: string) => labelsService.deleteLabelGroup(id),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: labelKeys.lists() });
         toast.success(t('labelGroupDeleted'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToDeleteLabelGroup')),
   });
}

export function useCreateLabel() {
   const t = useTranslations('shared');
   const { orgId } = useParams<{ orgId?: string }>();

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (payload: Partial<LabelItem>) =>
         labelsService.createLabel({ workspaceId: orgId, ...payload }),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: labelKeys.lists() });
         toast.success(t('labelCreated'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToCreateLabel'));
      },
   });
}

export function useUpdateLabel() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<LabelItem> }) =>
         labelsService.updateLabel(id, payload),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: labelKeys.lists() });
         toast.success(t('labelUpdated'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToUpdateLabel')),
   });
}

export function useDeleteLabel() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (id: string) => labelsService.deleteLabel(id),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: labelKeys.lists() });
         toast.success(t('labelDeleted'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToDeleteLabel')),
   });
}
