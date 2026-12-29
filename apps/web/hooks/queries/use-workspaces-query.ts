import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
   workspacesService,
   Workspace,
   CreateWorkspacePayload,
   JoinWorkspacePayload,
} from '@/services/workspaces.service';
import { useParams } from 'next/navigation';
import { workspaceKeys } from './keys';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

export function useWorkspaces() {
   return useQuery({
      queryKey: workspaceKeys.lists(),
      queryFn: () => workspacesService.getWorkspaces(),
   });
}

function useWorkspaceRole() {
   const { orgId } = useParams<{ orgId?: string }>();
   const { data: workspaces = [] } = useWorkspaces();
   return workspaces.find((workspace) => workspace.slug === orgId || workspace.id === orgId)?.role;
}

/** Whether the current member is only a guest of the open workspace. */
export function useIsWorkspaceGuest() {
   return useWorkspaceRole() === 'Guest';
}

/** Whether the current member owns or administers the open workspace. */
export function useIsWorkspaceAdmin() {
   const role = useWorkspaceRole();
   return role === 'Owner' || role === 'Admin';
}

export function useWorkspace(idOrSlug: string, enabled = true) {
   return useQuery({
      queryKey: workspaceKeys.detail(idOrSlug),
      queryFn: () => workspacesService.getWorkspace(idOrSlug),
      enabled: Boolean(idOrSlug) && enabled,
   });
}

export function useCreateWorkspace() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (payload: CreateWorkspacePayload) => workspacesService.createWorkspace(payload),
      onSuccess: (newWorkspace) => {
         queryClient.invalidateQueries({ queryKey: workspaceKeys.lists() });
         toast.success(t('workspaceNameCreatedSuccessfully', { name: newWorkspace.name }));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToCreateWorkspace'));
      },
   });
}

export function useJoinWorkspace() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (payload: JoinWorkspacePayload) => workspacesService.joinWorkspace(payload),
      onSuccess: (joinedWorkspace) => {
         queryClient.invalidateQueries({ queryKey: workspaceKeys.lists() });
         toast.success(t('joinedWorkspaceName', { name: joinedWorkspace.name }));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToJoinWorkspace'));
      },
   });
}
