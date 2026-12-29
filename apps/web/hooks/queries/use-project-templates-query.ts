import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
   CreateProjectTemplatePayload,
   projectTemplatesService,
} from '@/services/project-templates.service';
import { projectKeys, projectTemplateKeys } from './keys';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

export function useProjectTemplates(workspaceId?: string, teamId?: string) {
   return useQuery({
      queryKey: projectTemplateKeys.list(workspaceId, teamId),
      queryFn: () => projectTemplatesService.getTemplates(workspaceId, teamId),
      enabled: Boolean(workspaceId),
   });
}
export function useCreateProjectTemplate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (payload: CreateProjectTemplatePayload) =>
         projectTemplatesService.createTemplate(payload),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: projectTemplateKeys.lists() });
         toast.success(t('projectTemplateCreated'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToCreateProjectTemplate')),
   });
}
export function useUpdateProjectTemplate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: ({
         id,
         payload,
      }: {
         id: string;
         payload: Partial<CreateProjectTemplatePayload>;
      }) => projectTemplatesService.updateTemplate(id, payload),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: projectTemplateKeys.all });
         toast.success(t('projectTemplateUpdated'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToUpdateProjectTemplate')),
   });
}
export function useDuplicateProjectTemplate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (id: string) => projectTemplatesService.duplicateTemplate(id),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: projectTemplateKeys.lists() });
         toast.success(t('projectTemplateDuplicated'));
      },
      onError: (error: Error) =>
         toast.error(error.message || t('failedToDuplicateProjectTemplate')),
   });
}
export function useDeleteProjectTemplate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (id: string) => projectTemplatesService.deleteTemplate(id),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: projectTemplateKeys.lists() });
         toast.success(t('projectTemplateDeleted'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToDeleteProjectTemplate')),
   });
}
export function useCreateProjectFromTemplate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: ({
         id,
         name,
         teamId,
         overrides,
      }: {
         id: string;
         name: string;
         teamId: string;
         overrides?: Record<string, unknown>;
      }) => projectTemplatesService.createProjectFromTemplate(id, { name, teamId, overrides }),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
         toast.success(t('projectCreatedFromTemplate'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToCreateProjectFrom')),
   });
}
