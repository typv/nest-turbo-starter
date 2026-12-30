'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useIntersectionObserver } from 'usehooks-ts';
import { documentKeys } from '@/hooks/queries/keys';
import { documentsService, type DriveEntry, type DriveItem } from '@/services/documents.service';
import { canPreview } from './file-preview-dialog';

/** Shorter than the 15 minutes a signed URL stays valid. */
const THUMBNAIL_REUSE_MS = 10 * 60 * 1000;

const isImage = (item: DriveItem) =>
   canPreview(item) && Boolean(item.contentType?.startsWith('image/'));

/** The picture itself for an image file, the icon for everything else. */
export function DocumentCover({ target }: { target: DriveEntry }) {
   const icon = (
      <span aria-hidden className="text-5xl leading-none">
         {target.entry.icon}
      </span>
   );

   return (
      <div className="-mx-3 -mt-3 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-t-lg border-b border-border/60 bg-muted/40">
         {target.type === 'document' && isImage(target.entry) ? (
            <ImageThumbnail id={target.entry.id} fallback={icon} />
         ) : (
            icon
         )}
      </div>
   );
}

/** Asks for the signed URL only once the card scrolls into view. */
function ImageThumbnail({ id, fallback }: { id: string; fallback: React.ReactNode }) {
   const { ref, isIntersecting } = useIntersectionObserver({ freezeOnceVisible: true });
   const { data } = useQuery({
      queryKey: [...documentKeys.detail(id), 'thumbnail'],
      queryFn: () => documentsService.getPreviewUrl(id),
      enabled: isIntersecting,
      staleTime: THUMBNAIL_REUSE_MS,
      gcTime: THUMBNAIL_REUSE_MS,
   });
   const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
   const url = data?.previewUrl;

   return (
      <div ref={ref} className="flex size-full items-center justify-center">
         {url && url !== failedUrl ? (
            // The URL is signed and short-lived, so next/image cannot optimize it.
            // eslint-disable-next-line @next/next/no-img-element
            <img
               src={url}
               alt=""
               draggable={false}
               decoding="async"
               className="size-full object-cover"
               onError={() => setFailedUrl(url)}
            />
         ) : (
            fallback
         )}
      </div>
   );
}
