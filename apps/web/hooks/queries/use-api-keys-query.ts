import { apiKeysService } from '@/services/api-keys.service';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiKeyKeys } from './keys';
import { useTranslations } from 'use-intl';

export function useApiKeys() {
   return useQuery({ queryKey: apiKeyKeys.all, queryFn: apiKeysService.list });
}

export function useCreateApiKey() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: apiKeysService.create,
      // The response holds the full key; do not keep it in the mutation cache.
      gcTime: 0,
      onSuccess: () => {
         void queryClient.invalidateQueries({ queryKey: apiKeyKeys.all });
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToCreateApiKey'));
      },
   });
}

export function useRevokeApiKey() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: apiKeysService.revoke,
      onSuccess: () => {
         toast.success(t('apiKeyRevoked'));
         return queryClient.invalidateQueries({ queryKey: apiKeyKeys.all });
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToRevokeApiKey'));
      },
   });
}
