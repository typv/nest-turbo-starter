'use client';

import * as React from 'react';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useDriveFolders, useUpdateDriveEntry } from '@/hooks/queries/use-documents-query';
import { folderOptions } from '@/lib/documents-tree';
import type { Drive } from '@/lib/drive';
import { cn } from '@/lib/utils';
import type { DriveEntry } from '@/services/documents.service';
import { useTranslations } from 'use-intl';

interface MoveDialogProps {
   drive: Drive;
   target: DriveEntry;
   onClose: () => void;
}

export function MoveDialog({ drive, target, onClose }: MoveDialogProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const current =
      target.type === 'folder' ? target.entry.parentId : (target.entry.folderId ?? null);
   const [destination, setDestination] = React.useState<string | null>(current);
   const { data: folders = [], isLoading, isError, error, refetch } = useDriveFolders(drive, true);
   const update = useUpdateDriveEntry();

   const options = folderOptions(folders, target.type === 'folder' ? target.entry.id : undefined);

   const handleMove = () => {
      update.mutate({ target, changes: { destinationId: destination } }, { onSuccess: onClose });
   };

   const optionClass = (selected: boolean) =>
      cn('w-full justify-start gap-2 font-normal', selected && 'bg-accent');

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent className="sm:max-w-[440px]">
            <DialogHeader>
               <DialogTitle className="text-base truncate">
                  {t('moveName', { name: target.entry.name })}
               </DialogTitle>
            </DialogHeader>
            <div className="max-h-[50vh] overflow-y-auto space-y-0.5">
               {isError ? (
                  <QueryErrorState
                     subject={tCatalog('subject.folders')}
                     error={error}
                     onRetry={() => refetch()}
                     compact
                  />
               ) : isLoading ? (
                  <Skeleton className="h-20 w-full" />
               ) : (
                  <>
                     <Button
                        variant="ghost"
                        size="sm"
                        aria-pressed={destination === null}
                        className={optionClass(destination === null)}
                        onClick={() => setDestination(null)}
                     >
                        {t('documentsRoot')}
                     </Button>
                     {options.map(({ folder, depth, disabled }) => (
                        <Button
                           key={folder.id}
                           variant="ghost"
                           size="sm"
                           disabled={disabled}
                           aria-pressed={destination === folder.id}
                           className={optionClass(destination === folder.id)}
                           style={{ paddingLeft: `${(depth + 1) * 16 + 8}px` }}
                           onClick={() => setDestination(folder.id)}
                        >
                           <span aria-hidden>{folder.icon}</span>
                           <span className="truncate">{folder.name}</span>
                        </Button>
                     ))}
                  </>
               )}
            </div>
            <DialogFooter>
               <Button variant="ghost" size="sm" onClick={onClose}>
                  {tCommon('cancel')}
               </Button>
               <Button
                  size="sm"
                  disabled={destination === current || update.isPending}
                  onClick={handleMove}
               >
                  {t('moveHere')}
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}
