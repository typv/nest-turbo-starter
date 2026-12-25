import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { documentKeys } from '@/hooks/queries/keys';
import { createUploadQueue, UploadTask } from '@/lib/upload-queue';
import { documentsService } from '@/services/documents.service';

export function useUploadQueue(workspaceId: string) {
   const queryClient = useQueryClient();
   const [tasks, setTasks] = React.useState<UploadTask[]>([]);
   const [queue] = React.useState(() =>
      createUploadQueue({
         upload: (file, folderId) => documentsService.uploadFile(workspaceId, folderId, file),
         onChange: setTasks,
         onUploaded: () => queryClient.invalidateQueries({ queryKey: documentKeys.lists() }),
      })
   );

   return { tasks, add: queue.add, retry: queue.retry, clear: queue.clearFinished };
}
