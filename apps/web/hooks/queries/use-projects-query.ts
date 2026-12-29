import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
   projectsService,
   ProjectMilestonePatchPayload,
   ProjectMilestonePayload,
   Project,
   ProjectDependencyRelation,
   ProjectUpdatePatchPayload,
   ProjectUpdatePayload,
} from '@/services/projects.service';
import { projectKeys } from './keys';
import { toast } from 'sonner';
import { useParams } from 'next/navigation';
import { useWorkspaces } from './use-workspaces-query';
import { useTranslations } from 'use-intl';

export function useProjects(teamId?: string, workspaceId?: string) {
   const { orgId } = useParams<{ orgId?: string }>();
   const { data: workspaces = [], isFetched: workspacesFetched } = useWorkspaces();
   const resolvedWorkspaceId =
      workspaceId ||
      workspaces.find((workspace) => workspace.slug === orgId || workspace.id === orgId)?.id;
   const hasRouteWorkspace = Boolean(workspaceId || orgId);
   return useQuery({
      queryKey: projectKeys.list(teamId, resolvedWorkspaceId),
      queryFn: () => projectsService.getProjects(teamId, resolvedWorkspaceId),
      enabled: !hasRouteWorkspace || (workspacesFetched && Boolean(resolvedWorkspaceId)),
   });
}

export function useProject(id: string, enabled = true) {
   return useQuery({
      queryKey: projectKeys.detail(id),
      queryFn: () => projectsService.getProjectById(id),
      enabled: Boolean(id) && enabled,
   });
}

export function useProjectSubscription(id: string, enabled = true) {
   return useQuery({
      queryKey: projectKeys.subscription(id),
      queryFn: () => projectsService.getSubscription(id),
      enabled: Boolean(id) && enabled,
   });
}

export function useToggleProjectSubscription() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ id, subscribed }: { id: string; subscribed: boolean }) =>
         subscribed ? projectsService.subscribe(id) : projectsService.unsubscribe(id),
      onSuccess: (result, { id }) => {
         queryClient.setQueryData(projectKeys.subscription(id), result);
         queryClient.invalidateQueries({ queryKey: projectKeys.detail(id) });
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToUpdateProjectSubscription'));
      },
   });
}

export function useProjectMembers(id: string, enabled = true) {
   return useQuery({
      queryKey: projectKeys.members(id),
      queryFn: () => projectsService.getProjectMembers(id),
      enabled: Boolean(id) && enabled,
   });
}

export function useUpdateProjectMembers() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ projectId, memberIds }: { projectId: string; memberIds: string[] }) =>
         projectsService.replaceProjectMembers(projectId, memberIds),
      onSuccess: (members, { projectId }) => {
         queryClient.setQueryData(projectKeys.members(projectId), members);
         queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
         toast.success(t('projectMembersUpdated'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToUpdateProjectMembers'));
      },
   });
}

export function useProjectOverview(id: string, enabled = true) {
   return useQuery({
      queryKey: projectKeys.overview(id),
      queryFn: () => projectsService.getProjectOverview(id),
      enabled: Boolean(id) && enabled,
   });
}

export function useProjectDetail(id: string, enabled = true) {
   return useQuery({
      queryKey: projectKeys.activity(id),
      queryFn: () => projectsService.getProjectDetail(id),
      enabled: Boolean(id) && enabled,
   });
}

export function useCreateProject() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (payload: Partial<Project>) => projectsService.createProject(payload),
      onSuccess: (newProject) => {
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
         toast.success(t('projectNameCreated', { name: newProject.name }));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToCreateProject'));
      },
   });
}

export function useUpdateProject() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<Project> }) =>
         projectsService.updateProject(id, payload),
      onSuccess: (updated) => {
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
         queryClient.invalidateQueries({ queryKey: projectKeys.detail(updated.id) });
         queryClient.invalidateQueries({ queryKey: projectKeys.activity(updated.id) });
         toast.success(t('projectUpdated'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToUpdateProject'));
      },
   });
}

export function useCreateProjectDependency() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({
         projectId,
         relation,
         relatedProjectId,
      }: {
         projectId: string;
         relation: ProjectDependencyRelation;
         relatedProjectId: string;
      }) => projectsService.createDependency(projectId, { relation, projectId: relatedProjectId }),
      onSuccess: (project, { relatedProjectId }) => {
         queryClient.setQueryData(projectKeys.detail(project.id), project);
         queryClient.invalidateQueries({ queryKey: projectKeys.detail(relatedProjectId) });
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
         toast.success(t('projectDependencyAdded'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToAddProjectDependency'));
      },
   });
}

export function useDeleteProjectDependency() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({
         projectId,
         relation,
         relatedProjectId,
      }: {
         projectId: string;
         relation: ProjectDependencyRelation;
         relatedProjectId: string;
      }) => projectsService.deleteDependency(projectId, relation, relatedProjectId),
      onSuccess: (project, { relatedProjectId }) => {
         queryClient.setQueryData(projectKeys.detail(project.id), project);
         queryClient.invalidateQueries({ queryKey: projectKeys.detail(relatedProjectId) });
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
         toast.success(t('projectDependencyRemoved'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToRemoveProjectDependency'));
      },
   });
}

export function useDeleteProject() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (id: string) => projectsService.deleteProject(id),
      onSuccess: (_, id) => {
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
         queryClient.removeQueries({ queryKey: projectKeys.detail(id) });
         toast.success(t('projectDeleted'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToDeleteProject'));
      },
   });
}

export function usePostProjectUpdate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ projectId, payload }: { projectId: string; payload: ProjectUpdatePayload }) =>
         projectsService.postProjectUpdate(projectId, payload),
      onSuccess: (_, { projectId }) => {
         queryClient.invalidateQueries({ queryKey: projectKeys.activity(projectId) });
         toast.success(t('projectUpdatePosted'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToPostUpdate'));
      },
   });
}

export function useUpdateProjectUpdate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({
         projectId,
         updateId,
         payload,
      }: {
         projectId: string;
         updateId: string;
         payload: ProjectUpdatePatchPayload;
      }) => projectsService.updateProjectUpdate(projectId, updateId, payload),
      onSuccess: (detail, { projectId }) => {
         queryClient.setQueryData(projectKeys.activity(projectId), detail);
         queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
         toast.success(t('projectUpdateEdited'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToEditProjectUpdate')),
   });
}

export function useDeleteProjectUpdate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ projectId, updateId }: { projectId: string; updateId: string }) =>
         projectsService.deleteProjectUpdate(projectId, updateId),
      onSuccess: (detail, { projectId }) => {
         queryClient.setQueryData(projectKeys.activity(projectId), detail);
         queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
         toast.success(t('projectUpdateDeleted'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToDeleteProjectUpdate')),
   });
}

export function useAddMilestone() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({
         projectId,
         payload,
      }: {
         projectId: string;
         payload: ProjectMilestonePayload;
      }) => projectsService.addMilestone(projectId, payload),
      onSuccess: (_, { projectId }) => {
         queryClient.invalidateQueries({ queryKey: projectKeys.activity(projectId) });
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
         toast.success(t('milestoneAdded'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToAddMilestone'));
      },
   });
}

export function useToggleMilestone() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ projectId, milestoneId }: { projectId: string; milestoneId: string }) =>
         projectsService.toggleMilestone(projectId, milestoneId),
      onSuccess: (_, { projectId }) => {
         queryClient.invalidateQueries({ queryKey: projectKeys.activity(projectId) });
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToUpdateMilestone'));
      },
   });
}

export function useUpdateMilestone() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({
         projectId,
         milestoneId,
         payload,
      }: {
         projectId: string;
         milestoneId: string;
         payload: ProjectMilestonePatchPayload;
      }) => projectsService.updateMilestone(projectId, milestoneId, payload),
      onSuccess: (detail, { projectId }) => {
         queryClient.setQueryData(projectKeys.activity(projectId), detail);
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
         toast.success(t('milestoneUpdated'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToUpdateMilestone')),
   });
}

export function useDeleteMilestone() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ projectId, milestoneId }: { projectId: string; milestoneId: string }) =>
         projectsService.deleteMilestone(projectId, milestoneId),
      onSuccess: (detail, { projectId }) => {
         queryClient.setQueryData(projectKeys.activity(projectId), detail);
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
         toast.success(t('milestoneDeleted'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToDeleteMilestone')),
   });
}

export function useReorderMilestones() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ projectId, milestoneIds }: { projectId: string; milestoneIds: string[] }) =>
         projectsService.reorderMilestones(projectId, milestoneIds),
      onSuccess: (detail, { projectId }) => {
         queryClient.setQueryData(projectKeys.activity(projectId), detail);
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
      },
      onError: (error: Error) => toast.error(error.message || t('failedToReorderMilestones')),
   });
}
