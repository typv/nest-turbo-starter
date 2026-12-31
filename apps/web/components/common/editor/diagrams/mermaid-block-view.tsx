'use client';

import * as React from 'react';
import {
   NodeViewContent,
   NodeViewWrapper,
   type NodeViewProps,
   useEditorState,
} from '@tiptap/react';
import { Code, TriangleAlert } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { DiagramDownloadMenu } from './diagram-download-menu';
import { mermaidTitle, mermaidToFileSvg } from './diagram-files';
import { DiagramToolbar, EnlargeButton } from './diagram-toolbar';
import { DiagramZoom } from './diagram-zoom';
import { SvgImage } from './svg-image';
import { useMermaidSvg } from './use-mermaid-svg';

/** The code shows only while the cursor is in it, so nobody types into hidden text. */
export function MermaidBlockView({ editor, node, getPos }: NodeViewProps) {
   const t = useTranslations('diagrams');
   const { resolvedTheme } = useTheme();
   const code = node.textContent;
   const { svg, error } = useMermaidSvg(code, resolvedTheme === 'dark');
   const label = mermaidTitle(code) ?? t('mermaidDiagram');
   const [isZoomed, setIsZoomed] = React.useState(false);

   const isEditing = useEditorState({
      editor,
      selector: ({ editor: current }) => {
         const start = getPos();
         if (start === undefined || !current.isEditable || !current.isFocused) return false;
         const { from, to } = current.state.selection;
         return from > start && to < start + node.nodeSize;
      },
   });

   const edit = () => {
      const start = getPos();
      if (start === undefined) return;
      editor
         .chain()
         .focus()
         .setTextSelection(start + node.nodeSize - 1)
         .run();
   };

   return (
      <NodeViewWrapper
         data-diagram="mermaid"
         className="my-3 overflow-hidden rounded-lg border border-border/60"
      >
         <DiagramToolbar label={label}>
            {editor.isEditable && !isEditing && (
               <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  // The editor must not take the click as one on its own text.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => {
                     event.stopPropagation();
                     edit();
                  }}
               >
                  <Code className="size-3.5" />
                  {t('editCode')}
               </Button>
            )}
            {svg && <EnlargeButton onClick={() => setIsZoomed(true)} />}
            {svg && !error && (
               <DiagramDownloadMenu
                  name={label}
                  toSvg={() => mermaidToFileSvg(code)}
                  source={{
                     label: t('mermaidSource'),
                     extension: 'mmd',
                     type: 'text/plain',
                     content: () => code,
                  }}
               />
            )}
         </DiagramToolbar>
         <pre
            spellCheck={false}
            className={cn('!m-0 !rounded-none !border-0 !border-b', !isEditing && 'hidden')}
         >
            <NodeViewContent<'code'> as="code" />
         </pre>
         <div contentEditable={false} className="select-none">
            <div className="p-4">
               {svg ? (
                  <SvgImage
                     svg={svg}
                     alt={label}
                     className={cn('h-auto max-w-full cursor-zoom-in', error && 'opacity-40')}
                     onClick={() => setIsZoomed(true)}
                  />
               ) : code.trim() ? (
                  !error && <Skeleton className="h-32 w-full" />
               ) : (
                  <p className="text-sm text-muted-foreground">{t('emptyMermaid')}</p>
               )}
            </div>
            {error && (
               <p
                  role="alert"
                  className="flex items-start gap-2 border-t border-border/60 px-4 py-2 text-xs text-destructive"
               >
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">
                     {error.line
                        ? t('mermaidErrorAtLine', { line: error.line, message: error.message })
                        : error.message}
                  </span>
               </p>
            )}
         </div>
         {svg && <DiagramZoom svg={svg} alt={label} open={isZoomed} onOpenChange={setIsZoomed} />}
      </NodeViewWrapper>
   );
}
