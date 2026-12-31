'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useSaveDrawing } from '@/hooks/queries/use-drawings-query';
import { isTooLarge } from '@/lib/excalidraw-scene';
import { ApiError } from '@/services/api-client';
import type { Drawing } from '@/services/drawings.service';
import type { CanvasSnapshot } from './excalidraw-canvas';
import { setExcalidrawFontPath } from './excalidraw-library';

const ExcalidrawCanvas = dynamic(
   () => {
      setExcalidrawFontPath();
      return import('./excalidraw-canvas');
   },
   { ssr: false, loading: () => <Skeleton className="size-full rounded-none" /> }
);

interface ExcalidrawDialogProps {
   documentId: string;
   /** The stored drawing being changed; null for a new one. */
   base: Drawing | null;
   onSaved: (drawing: Drawing) => void;
   /** The drawing was stored next to the one that someone else changed. */
   onSavedAsNew: (drawing: Drawing) => void;
   onReload: () => void;
   onClose: () => void;
}

export function ExcalidrawDialog({
   documentId,
   base,
   onSaved,
   onSavedAsNew,
   onReload,
   onClose,
}: ExcalidrawDialogProps) {
   const t = useTranslations('diagrams');
   const tCommon = useTranslations('common');
   const tShared = useTranslations('shared');
   const { resolvedTheme } = useTheme();
   const save = useSaveDrawing(documentId);
   const snapshotRef = React.useRef<(() => CanvasSnapshot) | null>(null);
   const [isLeaving, setIsLeaving] = React.useState(false);
   const [failure, setFailure] = React.useState<{ isConflict: boolean; message: string } | null>(
      null
   );

   React.useEffect(() => {
      const warn = (event: BeforeUnloadEvent) => {
         if (snapshotRef.current?.().isChanged) event.preventDefault();
      };
      window.addEventListener('beforeunload', warn);
      return () => window.removeEventListener('beforeunload', warn);
   }, []);

   const submit = (target: Drawing | null, onStored: (drawing: Drawing) => void) => {
      const snapshot = snapshotRef.current?.();
      if (!snapshot || save.isPending) return;
      if (isTooLarge(snapshot.scene)) {
         setFailure({ isConflict: false, message: t('drawingTooLarge') });
         return;
      }
      setFailure(null);
      save.mutate(
         { scene: snapshot.scene, base: target },
         {
            onSuccess: (drawing) => {
               if (snapshot.hasImages) toast.warning(t('imagesNotSaved'));
               onStored(drawing);
            },
            onError: (error) =>
               setFailure({
                  isConflict: error instanceof ApiError && error.status === 409,
                  message: error.message || t('drawingNotSaved'),
               }),
         }
      );
   };

   const leave = () => {
      if (snapshotRef.current?.().isChanged) setIsLeaving(true);
      else onClose();
   };

   return (
      // Not modal: Excalidraw puts its own dialogs next to this one, and a modal
      // dialog would make them impossible to click.
      <Dialog open modal={false}>
         <DialogContent
            showCloseButton={false}
            onEscapeKeyDown={(event) => event.preventDefault()}
            onInteractOutside={(event) => event.preventDefault()}
            // Movement would leave Excalidraw with a wrong idea of where it is on the screen.
            className="inset-0 flex h-dvh max-h-none max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 data-[state=open]:animate-none sm:max-w-none"
         >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
               <DialogTitle className="text-sm font-medium">{t('drawing')}</DialogTitle>
               <DialogDescription className="sr-only">{t('drawingDialogHint')}</DialogDescription>
               <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={leave} disabled={save.isPending}>
                     {tShared('close')}
                  </Button>
                  <Button
                     size="sm"
                     onClick={() => submit(base, onSaved)}
                     disabled={save.isPending || failure?.isConflict}
                  >
                     {save.isPending ? t('saving') : tCommon('save')}
                  </Button>
               </div>
            </div>
            {failure && (
               <Alert variant="destructive" className="rounded-none border-x-0 border-t-0">
                  <AlertTitle>
                     {failure.isConflict ? t('someoneElseChangedDrawing') : t('drawingNotSaved')}
                  </AlertTitle>
                  <AlertDescription className="space-y-2">
                     <p>{failure.isConflict ? t('yourDrawingIsStillHere') : failure.message}</p>
                     {failure.isConflict && (
                        <div className="flex flex-wrap gap-2">
                           <Button
                              size="sm"
                              variant="outline"
                              disabled={save.isPending}
                              onClick={() => submit(null, onSavedAsNew)}
                           >
                              {t('saveAsNewDrawing')}
                           </Button>
                           <Button
                              size="sm"
                              variant="outline"
                              disabled={save.isPending}
                              onClick={onReload}
                           >
                              {t('discardMineAndLoadLatest')}
                           </Button>
                        </div>
                     )}
                  </AlertDescription>
               </Alert>
            )}
            <div className="min-h-0 flex-1">
               <ExcalidrawCanvas
                  scene={base?.scene ?? null}
                  isDark={resolvedTheme === 'dark'}
                  snapshotRef={snapshotRef}
               />
            </div>
            <AlertDialog open={isLeaving} onOpenChange={setIsLeaving}>
               <AlertDialogContent>
                  <AlertDialogHeader>
                     <AlertDialogTitle>{t('discardChanges')}</AlertDialogTitle>
                     <AlertDialogDescription>{t('discardChangesHint')}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                     <AlertDialogCancel>{t('keepDrawing')}</AlertDialogCancel>
                     <AlertDialogAction onClick={onClose}>{t('discard')}</AlertDialogAction>
                  </AlertDialogFooter>
               </AlertDialogContent>
            </AlertDialog>
         </DialogContent>
      </Dialog>
   );
}
