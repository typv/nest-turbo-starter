import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import {
   costsService,
   CostReportQuery,
   CreateCostPayload,
   SetCostPricePayload,
   UpdateCostPayload,
} from '@/services/costs.service';
import { costKeys } from './keys';
import { useWorkspaces } from './use-workspaces-query';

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
   return useCostMutation((payload: CreateCostPayload) => costsService.create(payload), {
      success: 'Đã thêm chi phí',
      failure: 'Không thêm được chi phí',
   });
}

export function useUpdateCost() {
   return useCostMutation(
      ({ id, changes }: { id: string; changes: UpdateCostPayload }) =>
         costsService.update(id, changes),
      { success: 'Đã lưu chi phí', failure: 'Không lưu được chi phí' }
   );
}

export function useSetCostPrice() {
   return useCostMutation(
      ({ id, month, price }: { id: string; month: string; price: SetCostPricePayload }) =>
         costsService.setPrice(id, month, price),
      { success: 'Đã đổi giá', failure: 'Không đổi được giá' }
   );
}

export function useRemoveCostPrice() {
   return useCostMutation(
      ({ id, month }: { id: string; month: string }) => costsService.removePrice(id, month),
      { success: 'Đã xoá mốc giá', failure: 'Không xoá được mốc giá' }
   );
}

export function useRemoveCost() {
   return useCostMutation((id: string) => costsService.remove(id), {
      success: 'Đã xoá chi phí',
      failure: 'Không xoá được chi phí',
   });
}
