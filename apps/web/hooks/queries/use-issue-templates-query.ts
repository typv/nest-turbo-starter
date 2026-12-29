import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
   CreateIssueTemplatePayload,
   issueTemplatesService,
} from '@/services/issue-templates.service';
import { issueTemplateKeys } from './keys';
import { useTranslations } from 'use-intl';

export function useIssueTemplates(workspaceId?: string, teamId?: string) {
   return useQuery({
      queryKey: issueTemplateKeys.list(workspaceId, teamId),
      queryFn: () => issueTemplatesService.getTemplates(workspaceId, teamId),
      enabled: Boolean(workspaceId),
   });
}

export function useCreateIssueTemplate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (payload: CreateIssueTemplatePayload) =>
         issueTemplatesService.createTemplate(payload),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: issueTemplateKeys.lists() });
         toast.success(t('issueTemplateCreated'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToCreateIssueTemplate')),
   });
}

export function useUpdateIssueTemplate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<CreateIssueTemplatePayload> }) =>
         issueTemplatesService.updateTemplate(id, payload),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: issueTemplateKeys.all });
         toast.success(t('issueTemplateUpdated'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToUpdateIssueTemplate')),
   });
}

export function useDuplicateIssueTemplate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (id: string) => issueTemplatesService.duplicateTemplate(id),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: issueTemplateKeys.lists() });
         toast.success(t('issueTemplateDuplicated'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToDuplicateIssueTemplate')),
   });
}

export function useDeleteIssueTemplate() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (id: string) => issueTemplatesService.deleteTemplate(id),
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: issueTemplateKeys.lists() });
         toast.success(t('issueTemplateDeleted'));
      },
      onError: (error: Error) => toast.error(error.message || t('failedToDeleteIssueTemplate')),
   });
}
