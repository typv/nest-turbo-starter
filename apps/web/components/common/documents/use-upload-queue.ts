import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { documentKeys } from '@/hooks/queries/keys';
import type { Drive } from '@/lib/drive';
import { createUploadQueue, UploadTask } from '@/lib/upload-queue';
import { documentsService } from '@/services/documents.service';

/** Keeps the first drive it gets, so mount it anew for another drive. */
export function useUploadQueue(drive: Drive) {
   const queryClient = useQueryClient();
   const [tasks, setTasks] = React.useState<UploadTask[]>([]);
   const [queue] = React.useState(() =>
      createUploadQueue({
         upload: (file, folderId) => documentsService.uploadFile(drive, folderId, file),
         onChange: setTasks,
         onUploaded: () => queryClient.invalidateQueries({ queryKey: documentKeys.lists() }),
      })
   );

   return { tasks, add: queue.add, retry: queue.retry, clear: queue.clearFinished };
}
