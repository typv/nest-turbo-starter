import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { viewsService, View, CustomView, CreateViewPayload } from '@/services/views.service';
import { viewKeys } from './keys';
import { toast } from 'sonner';
import { useParams } from 'next/navigation';
import { useWorkspaces } from './use-workspaces-query';
import { useTranslations } from 'use-intl';

export type { View, CustomView };

export function useViews(
   filters?: { teamId?: string; projectId?: string; workspaceId?: string } | string
) {
   const { orgId } = useParams<{ orgId?: string }>();
   const { data: workspaces = [], isFetched: workspacesFetched } = useWorkspaces();
   const resolvedWorkspaceId =
      (typeof filters === 'object' ? filters?.workspaceId : undefined) ||
      workspaces.find((workspace) => workspace.slug === orgId || workspace.id === orgId)?.id;
   const parsedFilters = {
      ...(typeof filters === 'string' ? { teamId: filters } : filters),
      workspaceId: resolvedWorkspaceId,
   };
   const hasRouteWorkspace = Boolean(
      orgId || (typeof filters === 'object' && filters?.workspaceId)
   );
   return useQuery({
      queryKey: viewKeys.list(parsedFilters),
      queryFn: () => viewsService.getViews(parsedFilters),
      enabled: !hasRouteWorkspace || (workspacesFetched && Boolean(resolvedWorkspaceId)),
   });
}

export function useView(id: string, enabled = true) {
   return useQuery({
      queryKey: viewKeys.detail(id),
      queryFn: () => viewsService.getViewById(id),
      enabled: Boolean(id) && enabled,
   });
}

export function useCreateView() {
   const t = useTranslations('shared');
   const { orgId } = useParams<{ orgId?: string }>();

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (payload: CreateViewPayload) =>
         viewsService.createView({ workspaceId: orgId, ...payload }),
      onSuccess: (newView) => {
         queryClient.invalidateQueries({ queryKey: viewKeys.lists() });
         toast.success(t('viewNameCreated', { name: newView.name }));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToCreateView'));
      },
   });
}

export function useUpdateView() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<CreateViewPayload> }) =>
         viewsService.updateView(id, payload),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: viewKeys.lists() });
         queryClient.invalidateQueries({ queryKey: viewKeys.detail(updated.id) });
         toast.success(t('viewUpdated'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToUpdateView'));
      },
   });
}

export function useDeleteView() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (id: string) => viewsService.deleteView(id),
      onSuccess: (_, id) => {
         queryClient.invalidateQueries({ queryKey: viewKeys.lists() });
         queryClient.removeQueries({ queryKey: viewKeys.detail(id) });
         toast.success(t('viewDeleted'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToDeleteView'));
      },
   });
}
