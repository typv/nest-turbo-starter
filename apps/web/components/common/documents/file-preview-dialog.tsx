'use client';

import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { documentKeys } from '@/hooks/queries/keys';
import { documentsService } from '@/services/documents.service';
import { useTranslations } from 'use-intl';
import { storeText } from '@/i18n/store-text';

const PREVIEWABLE = new Set([
   'image/png',
   'image/jpeg',
   'image/gif',
   'image/webp',
   'application/pdf',
]);

interface StoredFile {
   id: string;
   name: string;
   contentType?: string | null;
}

/** Where the signed URLs of a file come from. */
type FileSource = Pick<typeof documentsService, 'getDownloadUrl' | 'getPreviewUrl'>;

export const canPreview = (file: Pick<StoredFile, 'contentType'>) =>
   PREVIEWABLE.has(file.contentType ?? '');

export async function downloadFile(id: string, source: FileSource = documentsService) {
   try {
      const { downloadUrl } = await source.getDownloadUrl(id);
      window.location.assign(downloadUrl);
   } catch (error) {
      toast.error(error instanceof Error ? error.message : storeText('failedToDownloadFile'));
   }
}

export function FilePreviewDialog({
   file,
   source = documentsService,
   onClose,
}: {
   file: StoredFile;
   source?: FileSource;
   onClose: () => void;
}) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');

   const { data, isError, error, refetch } = useQuery({
      queryKey: [...documentKeys.detail(file.id), 'preview'],
      queryFn: () => source.getPreviewUrl(file.id),
      // Signed URLs expire, so never reuse an old one.
      gcTime: 0,
      staleTime: Infinity,
   });

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent className="sm:max-w-4xl">
            <DialogHeader>
               <DialogTitle className="truncate pr-6 text-base">{file.name}</DialogTitle>
               <DialogDescription className="sr-only">{t('filePreview')}</DialogDescription>
            </DialogHeader>
            {isError ? (
               <QueryErrorState
                  subject={tCatalog('subject.preview')}
                  error={error}
                  onRetry={() => refetch()}
               />
            ) : !data ? (
               <Skeleton className="h-[60vh] w-full" />
            ) : file.contentType === 'application/pdf' ? (
               <iframe src={data.previewUrl} title={file.name} className="h-[70vh] w-full" />
            ) : (
               // The URL is signed and short-lived, so next/image cannot optimize it.
               // eslint-disable-next-line @next/next/no-img-element
               <img
                  src={data.previewUrl}
                  alt={file.name}
                  className="mx-auto max-h-[70vh] max-w-full object-contain"
               />
            )}
            <Button
               size="sm"
               variant="secondary"
               onClick={() => void downloadFile(file.id, source)}
            >
               <Download className="size-4" />
               {t('download')}
            </Button>
         </DialogContent>
      </Dialog>
   );
}
