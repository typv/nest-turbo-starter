'use client';

import { CheckCircle2, Loader2, RotateCw, TriangleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { UploadTask } from '@/lib/upload-queue';
import { useTranslations } from 'use-intl';

interface UploadQueuePanelProps {
   tasks: UploadTask[];
   onRetry: (id: number) => void;
   onClear: () => void;
}

export function UploadQueuePanel({ tasks, onRetry, onClear }: UploadQueuePanelProps) {
   const t = useTranslations('workspace');

   if (tasks.length === 0) return null;
   const busy = tasks.filter(
      (task) => task.status === 'waiting' || task.status === 'uploading'
   ).length;

   return (
      <section
         aria-label={t('uploads')}
         className="fixed bottom-4 right-4 z-40 w-[min(360px,calc(100vw-2rem))] rounded-lg border bg-popover shadow-lg"
      >
         <header className="flex items-center justify-between border-b px-3 py-2">
            <span role="status" className="text-sm font-medium">
               {busy > 0 ? t('uploadingBusyFiles', { busy }) : t('uploadsFinished')}
            </span>
            <Button variant="ghost" size="icon" className="size-6" onClick={onClear}>
               <X className="size-3.5" />
               <span className="sr-only">{t('clearFinishedUploads')}</span>
            </Button>
         </header>
         <ul className="max-h-60 overflow-y-auto">
            {tasks.map((task) => (
               <li key={task.id} className="flex items-start gap-2 px-3 py-2 text-xs">
                  {task.status === 'done' ? (
                     <CheckCircle2 aria-hidden className="size-4 shrink-0 text-green-600" />
                  ) : task.status === 'failed' ? (
                     <TriangleAlert aria-hidden className="size-4 shrink-0 text-destructive" />
                  ) : (
                     <Loader2 aria-hidden className="size-4 shrink-0 animate-spin" />
                  )}
                  <div className="min-w-0 flex-1">
                     <p className="truncate">{task.file.name}</p>
                     <p className="text-muted-foreground">{task.error ?? task.status}</p>
                  </div>
                  {task.status === 'failed' && (
                     <Button
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        onClick={() => onRetry(task.id)}
                     >
                        <RotateCw className="size-3.5" />
                        <span className="sr-only">{t('retryName', { name: task.file.name })}</span>
                     </Button>
                  )}
               </li>
            ))}
         </ul>
      </section>
   );
}
