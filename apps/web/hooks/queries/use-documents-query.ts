import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { documentsService, DriveEntry, DriveEntryChanges } from '@/services/documents.service';
import { documentKeys } from './keys';

export function useDriveListing(workspaceId: string, folderId?: string) {
   return useQuery({
      queryKey: documentKeys.list(workspaceId, folderId),
      queryFn: () => documentsService.browse(workspaceId, folderId),
   });
}

export function useDriveFolders(workspaceId: string, enabled: boolean) {
   return useQuery({
      queryKey: documentKeys.folders(workspaceId),
      queryFn: () => documentsService.listFolders(workspaceId),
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

export function useDriveSearch(workspaceId: string, q: string) {
   return useQuery({
      queryKey: documentKeys.search(workspaceId, q),
      queryFn: () => documentsService.search(workspaceId, q),
      enabled: q.length > 0,
   });
}

export function useDriveTrash(workspaceId: string) {
   return useQuery({
      queryKey: documentKeys.trash(workspaceId),
      queryFn: () => documentsService.listTrash(workspaceId),
   });
}
