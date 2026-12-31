'use client';

import * as React from 'react';
import { svgSize } from '@/lib/svg-size';
import { cn } from '@/lib/utils';

/**
 * Shows a generated drawing as an image and never as part of the page: scripts
 * and links inside an image cannot run, whatever the drawing contains.
 */
export function SvgImage({
   svg,
   alt,
   className,
   style,
   onClick,
}: {
   svg: string;
   alt: string;
   className?: string;
   style?: React.CSSProperties;
   /** For the mouse only: offer the same action as a button too. */
   onClick?: () => void;
}) {
   const [url, setUrl] = React.useState<string | null>(null);

   React.useEffect(() => {
      const next = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      setUrl(next);
      return () => URL.revokeObjectURL(next);
   }, [svg]);

   if (!url) return null;
   return (
      // A local object URL, so there is nothing for next/image to optimize.
      // eslint-disable-next-line @next/next/no-img-element
      <img
         src={url}
         alt={alt}
         {...svgSize(svg)}
         draggable={false}
         style={style}
         // The editor must not take the click as one on its own text.
         onMouseDown={onClick && ((event) => event.preventDefault())}
         onClick={
            onClick &&
            ((event) => {
               event.stopPropagation();
               onClick();
            })
         }
         className={cn('mx-auto block', className)}
      />
   );
}
