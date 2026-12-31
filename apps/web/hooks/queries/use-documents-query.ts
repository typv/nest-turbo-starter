import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Drive } from '@/lib/drive';
import { documentsService, DriveEntry, DriveEntryChanges } from '@/services/documents.service';
import { documentKeys } from './keys';
import { useTranslations } from 'use-intl';

export function useDriveListing(drive: Drive, folderId?: string) {
   return useQuery({
      queryKey: documentKeys.list(drive, folderId),
      queryFn: () => documentsService.browse(drive, folderId),
   });
}

/** Project members change elsewhere, so this is checked again on every visit. */
export function useOpenDriveProjects(workspaceId: string) {
   return useQuery({
      queryKey: documentKeys.openProjects(workspaceId),
      queryFn: () => documentsService.listOpenProjects(workspaceId),
      staleTime: 0,
   });
}

export function useArchitecturePage(projectId: string) {
   return useQuery({
      queryKey: documentKeys.architecture(projectId),
      queryFn: () => documentsService.findArchitecture(projectId),
   });
}

export function useCreateArchitecturePage(projectId: string) {
   const t = useTranslations('architecture');
   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (page: { name: string; content: string }) =>
         documentsService.createArchitecture({ projectId, ...page }),
      onSuccess: ({ documentId }) => {
         queryClient.setQueryData(documentKeys.architecture(projectId), { documentId });
         queryClient.invalidateQueries({ queryKey: documentKeys.lists() });
      },
      onError: (error: Error) => {
         toast.error(error.message || t('couldNotCreate'));
      },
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
   const t = useTranslations('shared');

   return useDriveMutation(documentsService.createFolder, {
      success: t('folderCreated'),
      failure: t('failedToCreateFolder'),
   });
}

export function useCreateDrivePage() {
   const t = useTranslations('shared');

   return useDriveMutation(documentsService.createPage, { failure: t('failedToCreateDocument') });
}

export function useUpdateDriveEntry() {
   const t = useTranslations('shared');

   return useDriveMutation(
      ({ target, changes }: { target: DriveEntry; changes: DriveEntryChanges }) =>
         documentsService.updateEntry(target, changes),
      { failure: t('failedToUpdate') }
   );
}

export function useRestoreDriveEntry() {
   const t = useTranslations('shared');

   return useDriveMutation((target: DriveEntry) => documentsService.restoreEntry(target), {
      success: t('restored'),
      failure: t('failedToRestore'),
   });
}

/** The confirmation toast offers to undo right away. */
export function useTrashDriveEntry() {
   const t = useTranslations('shared');

   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: (target: DriveEntry) => documentsService.trashEntry(target),
      onSuccess: (_, target) => {
         queryClient.invalidateQueries({ queryKey: documentKeys.lists() });
         toast.success(t('nameMovedToTrash', { name: target.entry.name }), {
            action: {
               label: t('undo'),
               onClick: () => {
                  documentsService
                     .restoreEntry(target)
                     .then(() => queryClient.invalidateQueries({ queryKey: documentKeys.lists() }))
                     .catch((error: Error) => toast.error(error.message || t('failedToRestore')));
               },
            },
         });
      },
      onError: (error: Error) => {
         toast.error(error.message || t('failedToMoveToTrash'));
      },
   });
}

export function usePurgeDriveEntry() {
   const t = useTranslations('shared');

   return useDriveMutation((target: DriveEntry) => documentsService.purgeEntry(target), {
      success: t('deletedPermanently'),
      failure: t('failedToDelete'),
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
