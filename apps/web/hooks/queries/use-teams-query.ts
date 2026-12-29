import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { teamsService, Team } from '@/services/teams.service';
import { teamKeys } from './keys';
import { toast } from 'sonner';
import { useParams } from 'next/navigation';
import { useWorkspaces } from './use-workspaces-query';
import { useTranslations } from 'use-intl';

export function useTeams(workspaceId?: string) {
   const { orgId } = useParams<{ orgId?: string }>();
   const { data: workspaces = [], isFetched: workspacesFetched } = useWorkspaces();
   const resolvedWorkspaceId =
      workspaceId ||
      workspaces.find((workspace) => workspace.slug === orgId || workspace.id === orgId)?.id;
   const hasRouteWorkspace = Boolean(workspaceId || orgId);
   return useQuery({
      queryKey: teamKeys.list(resolvedWorkspaceId),
      queryFn: () => teamsService.getTeams(resolvedWorkspaceId),
      enabled: !hasRouteWorkspace || (workspacesFetched && Boolean(resolvedWorkspaceId)),
   });
}

export function useTeam(id: string, enabled = true) {
   return useQuery({
      queryKey: teamKeys.detail(id),
      queryFn: () => teamsService.getTeamById(id),
      enabled: Boolean(id) && enabled,
   });
}

export function useCreateTeam() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (data: Partial<Team>) => teamsService.createTeam(data),
      onSuccess: (newTeam) => {
         queryClient.invalidateQueries({ queryKey: teamKeys.lists() });
         toast.success(t('teamNameCreated', { name: newTeam.name }));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToCreateTeam'));
      },
   });
}

export function useUpdateTeam() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ id, data }: { id: string; data: Partial<Team> }) =>
         teamsService.updateTeam(id, data),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: teamKeys.lists() });
         queryClient.invalidateQueries({ queryKey: teamKeys.detail(updated.id) });
         toast.success(t('teamSettingsSaved'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToUpdateTeam'));
      },
   });
}

export function useToggleJoinTeam() {
   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (id: string) => teamsService.toggleJoinTeam(id),
      onSuccess: async (updated) => {
         await Promise.all([
            queryClient.invalidateQueries({ queryKey: teamKeys.lists() }),
            queryClient.invalidateQueries({ queryKey: teamKeys.detail(updated.id) }),
         ]);
      },
   });
}

export function useDeleteTeam() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (id: string) => teamsService.deleteTeam(id),
      onSuccess: (_, id) => {
         queryClient.invalidateQueries({ queryKey: teamKeys.lists() });
         queryClient.removeQueries({ queryKey: teamKeys.detail(id) });
         toast.success(t('teamDeleted'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToDeleteTeam'));
      },
   });
}

export function useAddTeamMember() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ teamId, memberId }: { teamId: string; memberId: string }) =>
         teamsService.addTeamMember(teamId, memberId),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: teamKeys.lists() });
         queryClient.invalidateQueries({ queryKey: teamKeys.detail(updated.id) });
         toast.success(t('memberAdded'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToAddMember'));
      },
   });
}

export function useRemoveTeamMember() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ teamId, memberId }: { teamId: string; memberId: string }) =>
         teamsService.removeTeamMember(teamId, memberId),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: teamKeys.lists() });
         queryClient.invalidateQueries({ queryKey: teamKeys.detail(updated.id) });
         toast.success(t('memberRemoved'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToRemoveMember'));
      },
   });
}
