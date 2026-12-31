'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { svgSize } from '@/lib/svg-size';
import { SvgImage } from './svg-image';

const stop = (event: React.SyntheticEvent) => event.stopPropagation();

interface DiagramZoomProps {
   svg: string;
   alt: string;
   open: boolean;
   onOpenChange: (open: boolean) => void;
}

/** The picture in its full size or larger, for diagrams that the page has to shrink. */
export function DiagramZoom({ svg, alt, open, onOpenChange }: DiagramZoomProps) {
   const width = svgSize(svg)?.width;

   return (
      // Clicks and keys in the dialog would otherwise reach the editor around the block.
      <div onClick={stop} onKeyDown={stop}>
         <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
               aria-describedby={undefined}
               className="flex h-[90dvh] w-[95vw] max-w-none flex-col gap-3 p-4 sm:max-w-none"
            >
               <DialogTitle className="truncate pr-8 text-sm font-medium">{alt}</DialogTitle>
               <div className="min-h-0 flex-1 overflow-auto">
                  <SvgImage
                     svg={svg}
                     alt={alt}
                     className="h-auto max-w-none"
                     style={
                        width ? { width: `min(100%, ${width * 2}px)`, minWidth: width } : undefined
                     }
                  />
               </div>
            </DialogContent>
         </Dialog>
      </div>
   );
}
