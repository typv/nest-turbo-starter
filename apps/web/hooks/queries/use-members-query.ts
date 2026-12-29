import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { membersService, Member } from '@/services/members.service';
import { memberKeys } from './keys';
import { toast } from 'sonner';
import { useParams } from 'next/navigation';
import { useWorkspaces } from './use-workspaces-query';
import { useTranslations } from 'use-intl';

export function useMembers(workspaceId?: string, enabled = true) {
   const { orgId } = useParams<{ orgId?: string }>();
   const { data: workspaces = [], isFetched: workspacesFetched } = useWorkspaces();
   const resolvedWorkspaceId =
      workspaceId ||
      workspaces.find((workspace) => workspace.slug === orgId || workspace.id === orgId)?.id;
   const hasRouteWorkspace = Boolean(workspaceId || orgId);
   return useQuery({
      queryKey: memberKeys.list(resolvedWorkspaceId),
      queryFn: () => membersService.getMembers(resolvedWorkspaceId),
      enabled:
         enabled && (!hasRouteWorkspace || (workspacesFetched && Boolean(resolvedWorkspaceId))),
   });
}

export function useMember(id: string, enabled = true) {
   return useQuery({
      queryKey: memberKeys.detail(id),
      queryFn: () => membersService.getMemberById(id),
      enabled: Boolean(id) && enabled,
   });
}

export function useCreateMember() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (payload: Partial<Member>) => membersService.createMember(payload),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: memberKeys.lists() });
         toast.success(t('memberInvited'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToInviteMember'));
      },
   });
}

export function useUpdateMember() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<Member> }) =>
         membersService.updateMember(id, payload),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: memberKeys.lists() });
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToUpdateProfile'));
      },
   });
}
