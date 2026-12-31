import * as React from 'react';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { documentKeys } from '@/hooks/queries/keys';
import { storeText } from '@/i18n/store-text';
import type { Drive } from '@/lib/drive';
import { createUploadQueue, UploadTask } from '@/lib/upload-queue';
import { readDroppedEntries, treeFromPicker, uploadTree, type UploadTree } from '@/lib/upload-tree';
import { documentsService } from '@/services/documents.service';

function createDriveUploads(
   drive: Drive,
   queryClient: QueryClient,
   onChange: (tasks: UploadTask[]) => void
) {
   const refresh = () => queryClient.invalidateQueries({ queryKey: documentKeys.lists() });
   const queue = createUploadQueue({
      upload: (file, folderId) => documentsService.uploadFile(drive, folderId, file),
      onChange,
      onUploaded: refresh,
   });

   const addTree = async (tree: UploadTree, folderId: string | null) => {
      const failures = await uploadTree(tree, folderId, {
         createFolder: async (name, parentId) => {
            const folder = await documentsService.createFolder({ ...drive, name, parentId });
            void refresh();
            return folder.id;
         },
         addFiles: queue.add,
      });
      if (failures.length === 0) return;
      const [{ name, reason }] = failures;
      toast.error(storeText('foldersNotCreated', { count: failures.length, name }), {
         description: reason,
      });
   };

   const orToast = (work: Promise<void>) =>
      work.catch((error: Error) => {
         toast.error(error.message);
      });

   return {
      ...queue,
      /** Files and folders dropped from the desktop. */
      addEntries: (entries: FileSystemEntry[], folderId: string | null) =>
         orToast(
            readDroppedEntries(entries).then(({ tree, unreadable }) => {
               if (unreadable > 0) {
                  toast.error(storeText('someItemsCouldNotBeRead', { count: unreadable }));
               }
               return addTree(tree, folderId);
            })
         ),
      /** Everything inside a folder chosen with the folder picker. */
      addPicked: (files: File[], folderId: string | null) =>
         orToast((async () => addTree(treeFromPicker(files), folderId))()),
   };
}

/** Keeps the first drive it gets, so mount it anew for another drive. */
export function useUploadQueue(drive: Drive) {
   const queryClient = useQueryClient();
   const [tasks, setTasks] = React.useState<UploadTask[]>([]);
   const [uploads] = React.useState(() => createDriveUploads(drive, queryClient, setTasks));

   return {
      tasks,
      add: uploads.add,
      addEntries: uploads.addEntries,
      addPicked: uploads.addPicked,
      retry: uploads.retry,
      clear: uploads.clearFinished,
   };
}
