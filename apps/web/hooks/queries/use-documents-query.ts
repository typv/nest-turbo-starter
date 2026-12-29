import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Drive } from '@/lib/drive';
import { documentsService, DriveEntry, DriveEntryChanges } from '@/services/documents.service';
import { documentKeys } from './keys';

export function useDriveListing(drive: Drive, folderId?: string) {
   return useQuery({
      queryKey: documentKeys.list(drive, folderId),
      queryFn: () => documentsService.browse(drive, folderId),
   });
}

export function useDriveFolders(drive: Drive, enabled: boolean) {
   return useQuery({
      queryKey: documentKeys.folders(drive),
      queryFn: () => documentsService.listFolders(drive),
      enabled,
   });
}

/**
 * Always fetched fresh and never refetched behind the editor's back: the
 * editor owns the content and its version while it is open.
 */
export function useDrivePage(id: string) {
   return useQuery({
      queryKey: documentKeys.detail(id),
      queryFn: () => documentsService.getPage(id),
      gcTime: 0,
      staleTime: Infinity,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
   });
}

function useDriveMutation<TInput, TResult>(
   mutationFn: (input: TInput) => Promise<TResult>,
   messages: { success?: string; failure: string }
) {
   const queryClient = useQueryClient();

   return useMutation({
      mutationFn,
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: documentKeys.lists() });
         if (messages.success) toast.success(messages.success);
      },
      onError: (error: Error) => {
         toast.error(error.message || messages.failure);
      },
   });
}

export function useCreateDriveFolder() {
   return useDriveMutation(documentsService.createFolder, {
      success: 'Folder created',
      failure: 'Failed to create folder',
   });
}

export function useCreateDrivePage() {
   return useDriveMutation(documentsService.createPage, { failure: 'Failed to create document' });
}

export function useUpdateDriveEntry() {
   return useDriveMutation(
      ({ target, changes }: { target: DriveEntry; changes: DriveEntryChanges }) =>
         documentsService.updateEntry(target, changes),
      { failure: 'Failed to update' }
   );
}

export function useRestoreDriveEntry() {
   return useDriveMutation((target: DriveEntry) => documentsService.restoreEntry(target), {
      success: 'Restored',
      failure: 'Failed to restore',
   });
}

/** The confirmation toast offers to undo right away. */
export function useTrashDriveEntry() {
   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (target: DriveEntry) => documentsService.trashEntry(target),
      onSuccess: (_, target) => {
         queryClient.invalidateQueries({ queryKey: documentKeys.lists() });
         toast.success(`“${target.entry.name}” moved to trash`, {
            action: {
               label: 'Undo',
               onClick: () => {
                  documentsService
                     .restoreEntry(target)
                     .then(() => queryClient.invalidateQueries({ queryKey: documentKeys.lists() }))
                     .catch((error: Error) => toast.error(error.message || 'Failed to restore'));
               },
            },
         });
      },
      onError: (error: Error) => {
         toast.error(error.message || 'Failed to move to trash');
      },
   });
}

export function usePurgeDriveEntry() {
   return useDriveMutation((target: DriveEntry) => documentsService.purgeEntry(target), {
      success: 'Deleted permanently',
      failure: 'Failed to delete',
   });
}

export function useDriveSearch(drive: Drive, q: string) {
   return useQuery({
      queryKey: documentKeys.search(drive, q),
      queryFn: () => documentsService.search(drive, q),
      enabled: q.length > 0,
   });
}

export function useDriveTrash(drive: Drive) {
   return useQuery({
      queryKey: documentKeys.trash(drive),
      queryFn: () => documentsService.listTrash(drive),
   });
}
