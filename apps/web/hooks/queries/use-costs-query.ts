import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import {
   BillPlace,
   BillLine,
   costsService,
   CostReportQuery,
   CreateBillsPayload,
   SetExchangeRatePayload,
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

export interface FailedUpload {
   file: File;
   error: string;
}

interface SaveBillInput {
   workspaceId: string;
   /** Null for a new bill. */
   id: string | null;
   bill: BillLine & BillPlace;
   files: File[];
   removedFileIds: string[];
}

/**
 * Saves a bill, then its files. A file that fails does not undo the bill: it
 * is returned, so it can be sent again with the id of the bill.
 */
export function useSaveBill() {
   const t = useTranslations('shared');
   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: async ({ workspaceId, id, bill, files, removedFileIds }: SaveBillInput) => {
         const { projectId, month, paymentDate, ...line } = bill;
         const place = { projectId, month, paymentDate };
         const billId = id
            ? (await costsService.update(id, bill)).id
            : (await costsService.create({ workspaceId, ...place, bills: [line] })).ids[0];
         // Removed first, so that they do not count towards the limit of a bill.
         const removals = await Promise.allSettled(
            removedFileIds.map((fileId) => costsService.removeFile(fileId))
         );
         const uploads = await Promise.allSettled(
            files.map((file) => costsService.uploadFile(billId, file))
         );
         const failed: FailedUpload[] = uploads.flatMap((upload, index) =>
            upload.status === 'rejected'
               ? [
                    {
                       file: files[index],
                       error:
                          upload.reason instanceof Error
                             ? upload.reason.message
                             : t('failedToUploadAttachment'),
                    },
                 ]
               : []
         );
         return {
            billId,
            uploaded: uploads.flatMap((upload) =>
               upload.status === 'fulfilled' ? [upload.value] : []
            ),
            failed,
            failedRemovals: removedFileIds.filter((_, i) => removals[i].status === 'rejected'),
         };
      },
      onSuccess: ({ failed, failedRemovals }) => {
         if (failed.length + failedRemovals.length === 0) toast.success(t('billSaved'));
         else toast.error(t('billSavedWithoutSomeFiles'));
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToSaveBill'));
      },
      onSettled: () => queryClient.invalidateQueries({ queryKey: costKeys.all }),
   });
}

export function useCopyBills() {
   const t = useTranslations('shared');

   return useCostMutation((payload: CreateBillsPayload) => costsService.create(payload), {
      success: t('billsSaved'),
      failure: t('failedToSaveBill'),
   });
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

export function useRemoveBill() {
   const t = useTranslations('shared');

   return useCostMutation((id: string) => costsService.remove(id), {
      success: t('billDeleted'),
      failure: t('failedToDeleteBill'),
   });
}
