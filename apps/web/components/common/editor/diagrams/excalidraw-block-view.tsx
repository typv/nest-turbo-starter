'use client';

import * as React from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { PenLine, Trash2 } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDrawing } from '@/hooks/queries/use-drawings-query';
import { cn } from '@/lib/utils';
import { ApiError } from '@/services/api-client';
import type { Drawing } from '@/services/drawings.service';
import { DiagramDownloadMenu } from './diagram-download-menu';
import { toExcalidrawFile } from './diagram-files';
import { DiagramToolbar, EnlargeButton } from './diagram-toolbar';
import { DiagramZoom } from './diagram-zoom';
import type { ExcalidrawBlockOptions } from './excalidraw-block';
import { ExcalidrawDialog } from './excalidraw-dialog';
import { SvgImage } from './svg-image';
import { drawingToSvg, useDrawingSvg } from './use-drawing-svg';

export function ExcalidrawBlockView({
   editor,
   node,
   getPos,
   extension,
   deleteNode,
   selected,
}: NodeViewProps) {
   const t = useTranslations('diagrams');
   const tCommon = useTranslations('common');
   const { resolvedTheme } = useTheme();
   const { documentId } = extension.options as ExcalidrawBlockOptions;
   const drawingId = node.attrs.drawingId as string | null;
   const { data: drawing, error, isFetching, refetch } = useDrawing(documentId, drawingId);
   const { svg, hasFailed, retry } = useDrawingSvg(drawing?.scene, resolvedTheme === 'dark');
   const [isZoomed, setIsZoomed] = React.useState(false);
   const isMissing = error instanceof ApiError && error.status === 404;

   /** What the open dialog started from. A block without a drawing was just inserted. */
   const [session, setSession] = React.useState<{ base: Drawing | null; key: number } | null>(() =>
      drawingId ? null : { base: null, key: 0 }
   );

   const open = async () => {
      const { data } = drawingId ? await refetch() : { data: null };
      if (drawingId && !data) return;
      setSession({ base: data ?? null, key: 0 });
   };

   const leaveDialog = () => {
      setSession(null);
      // The keyboard goes on in the page, once the dialog has let go of it.
      requestAnimationFrame(() => {
         if (!editor.isDestroyed) editor.commands.focus(null, { scrollIntoView: false });
      });
   };

   const close = () => {
      leaveDialog();
      if (!drawingId) deleteNode();
   };

   const store = (saved: Drawing) => {
      leaveDialog();
      const position = getPos();
      if (drawingId || position === undefined) return;
      // Undo should take away the block, not leave one that lost its drawing.
      editor.view.dispatch(
         editor.state.tr
            .setNodeAttribute(position, 'drawingId', saved.id)
            .setMeta('addToHistory', false)
      );
   };

   const storeAsNew = (saved: Drawing) => {
      leaveDialog();
      const position = getPos();
      if (position === undefined) return;
      editor
         .chain()
         .insertContentAt(position + node.nodeSize, {
            type: node.type.name,
            attrs: { drawingId: saved.id },
         })
         .run();
      void refetch();
   };

   const reload = async () => {
      const { data } = await refetch();
      if (data) setSession((current) => ({ base: data, key: (current?.key ?? 0) + 1 }));
   };

   const message = (text: string, onRetry?: () => void) => (
      <div className="flex flex-wrap items-center justify-center gap-3 px-4 py-10 text-sm text-muted-foreground">
         {text}
         {onRetry && (
            <Button type="button" size="xs" variant="outline" onClick={onRetry}>
               {tCommon('retry')}
            </Button>
         )}
      </div>
   );

   const content = () => {
      if (!drawingId) return message(t('drawingNotSavedYet'));
      if (isMissing) return message(t('drawingNotFound'));
      if (error && !drawing) return message(t('drawingNotLoaded'), () => void refetch());
      if (hasFailed) return message(t('drawingNotLoaded'), retry);
      if (drawing?.scene.elements.length === 0) return message(t('emptyDrawing'));
      if (!svg) return <Skeleton className="h-40 w-full" />;
      return (
         <SvgImage
            svg={svg}
            alt={t('drawing')}
            className="h-auto max-w-full cursor-zoom-in"
            onClick={() => setIsZoomed(true)}
         />
      );
   };

   return (
      <NodeViewWrapper
         data-diagram="excalidraw"
         contentEditable={false}
         className={cn(
            'my-3 overflow-hidden rounded-lg border border-border/60',
            selected && 'ring-2 ring-ring'
         )}
         // Clicks and keys in here, and in the dialog, are none of the editor's business.
         onClick={(event: React.MouseEvent) => event.stopPropagation()}
         onKeyDown={(event: React.KeyboardEvent) => event.stopPropagation()}
      >
         <DiagramToolbar label={t('drawing')}>
            {editor.isEditable && !isMissing && (
               <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  disabled={isFetching}
                  onClick={() => void open()}
               >
                  <PenLine className="size-3.5" />
                  {t('editDrawing')}
               </Button>
            )}
            {svg && <EnlargeButton onClick={() => setIsZoomed(true)} />}
            {svg && drawing && (
               <DiagramDownloadMenu
                  name={t('drawing')}
                  toSvg={() => drawingToSvg(drawing.scene, false)}
                  source={{
                     label: t('excalidrawSource'),
                     extension: 'excalidraw',
                     type: 'application/json',
                     content: () => toExcalidrawFile(drawing.scene),
                  }}
               />
            )}
            {editor.isEditable && (
               <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  aria-label={t('removeDrawing')}
                  onClick={() => {
                     deleteNode();
                     editor.commands.focus();
                  }}
               >
                  <Trash2 className="size-3.5" />
               </Button>
            )}
         </DiagramToolbar>
         {content()}
         {svg && (
            <DiagramZoom svg={svg} alt={t('drawing')} open={isZoomed} onOpenChange={setIsZoomed} />
         )}
         {session && (
            <ExcalidrawDialog
               key={session.key}
               documentId={documentId}
               base={session.base}
               onSaved={store}
               onSavedAsNew={storeAsNew}
               onReload={() => void reload()}
               onClose={close}
            />
         )}
      </NodeViewWrapper>
   );
}
