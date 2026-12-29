import { storeText } from '../i18n/store-text';

export interface UploadTask {
   id: number;
   file: File;
   folderId: string | null;
   status: 'waiting' | 'uploading' | 'done' | 'failed';
   error?: string;
}

interface UploadQueueOptions {
   upload: (file: File, folderId: string | null) => Promise<unknown>;
   onChange: (tasks: UploadTask[]) => void;
   onUploaded: () => void;
   concurrency?: number;
}

/** Uploads a few files at a time; one failure never stops the others. */
export function createUploadQueue({
   upload,
   onChange,
   onUploaded,
   concurrency = 3,
}: UploadQueueOptions) {
   let tasks: UploadTask[] = [];
   let nextId = 1;
   let running = 0;

   const publish = (next: UploadTask[]) => {
      tasks = next;
      onChange(tasks);
   };
   const patch = (id: number, changes: Partial<UploadTask>) =>
      publish(tasks.map((task) => (task.id === id ? { ...task, ...changes } : task)));

   const run = async (task: UploadTask) => {
      running += 1;
      patch(task.id, { status: 'uploading', error: undefined });
      try {
         await upload(task.file, task.folderId);
         patch(task.id, { status: 'done' });
         onUploaded();
      } catch (error) {
         patch(task.id, {
            status: 'failed',
            error: error instanceof Error ? error.message : storeText('uploadFailed'),
         });
      } finally {
         running -= 1;
         pump();
      }
   };

   function pump() {
      while (running < concurrency) {
         const next = tasks.find((task) => task.status === 'waiting');
         if (!next) return;
         void run(next);
      }
   }

   return {
      add(files: File[], folderId: string | null) {
         publish([
            ...tasks,
            ...files.map((file) => ({
               id: nextId++,
               file,
               folderId,
               status: 'waiting' as const,
            })),
         ]);
         pump();
      },
      retry(id: number) {
         patch(id, { status: 'waiting', error: undefined });
         pump();
      },
      /** Removes the rows that need no further attention. */
      clearFinished() {
         publish(tasks.filter((task) => task.status === 'waiting' || task.status === 'uploading'));
      },
   };
}
