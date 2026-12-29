import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import {
   costsService,
   CostReportQuery,
   CreateCostPayload,
   SetCostPricePayload,
   SetExchangeRatePayload,
   UpdateCostPayload,
} from '@/services/costs.service';
import { costKeys } from './keys';
import { useWorkspaces } from './use-workspaces-query';
import { useTranslations } from 'use-intl';

/** Guests never see costs. The server enforces this; the UI only hides the entry points. */
export function useIsCostsHidden() {
   const { orgId } = useParams<{ orgId?: string }>();
   const { data: workspaces = [] } = useWorkspaces();
   return (
      workspaces.find((workspace) => workspace.slug === orgId || workspace.id === orgId)?.role ===
      'Guest'
   );
}

/** Always refreshed on mount: deleting or renaming a project changes the report too. */
export function useCostReport(query: CostReportQuery, enabled: boolean) {
   return useQuery({
      queryKey: costKeys.report(query),
      queryFn: () => costsService.getReport(query),
      placeholderData: keepPreviousData,
      staleTime: 0,
      enabled,
   });
}

function useCostMutation<TInput>(
   mutationFn: (input: TInput) => Promise<unknown>,
   messages: { success: string; failure: string }
) {
   const queryClient = useQueryClient();

   return useMutation({
      mutationFn,
      onSuccess: () => {
         toast.success(messages.success);
         return queryClient.invalidateQueries({ queryKey: costKeys.all });
      },
      onError: (error: Error) => {
         toast.error(error.message || messages.failure);
      },
   });
}

export function useCreateCost() {
   const t = useTranslations('shared');

   return useCostMutation((payload: CreateCostPayload) => costsService.create(payload), {
      success: t('costAdded'),
      failure: t('failedToAddCost'),
   });
}

export function useUpdateCost() {
   const t = useTranslations('shared');

   return useCostMutation(
      ({ id, changes }: { id: string; changes: UpdateCostPayload }) =>
         costsService.update(id, changes),
      { success: t('costSaved'), failure: t('failedToSaveCost') }
   );
}

export function useSetCostPrice() {
   const t = useTranslations('shared');

   return useCostMutation(
      ({ id, month, price }: { id: string; month: string; price: SetCostPricePayload }) =>
         costsService.setPrice(id, month, price),
      { success: t('priceChanged'), failure: t('failedToChangePrice') }
   );
}

export function useRemoveCostPrice() {
   const t = useTranslations('shared');

   return useCostMutation(
      ({ id, month }: { id: string; month: string }) => costsService.removePrice(id, month),
      { success: t('priceRemoved'), failure: t('failedToRemovePrice') }
   );
}

export function useSetExchangeRate() {
   const t = useTranslations('shared');

   return useCostMutation(
      ({ month, ...payload }: SetExchangeRatePayload & { month: string }) =>
         costsService.setRate(month, payload),
      { success: t('rateSaved'), failure: t('failedToSaveRate') }
   );
}

export function useRemoveExchangeRate() {
   const t = useTranslations('shared');

   return useCostMutation(
      ({ month, workspaceId }: { month: string; workspaceId: string }) =>
         costsService.removeRate(month, workspaceId),
      { success: t('rateRemoved'), failure: t('failedToRemoveRate') }
   );
}

export function useRemoveCost() {
   const t = useTranslations('shared');

   return useCostMutation((id: string) => costsService.remove(id), {
      success: t('costDeleted'),
      failure: t('failedToDeleteCost'),
   });
}
