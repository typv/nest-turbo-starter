'use client';

import * as React from 'react';

/** Long enough to skip the half-typed states of a line. */
const TYPING_PAUSE_MS = 300;

let loading: Promise<typeof import('mermaid').default> | null = null;

export function loadMermaid() {
   loading ??= import('mermaid')
      .then(({ default: mermaid }) => {
         mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
         return mermaid;
      })
      .catch((error) => {
         loading = null;
         throw error;
      });
   return loading;
}

export interface DiagramError {
   message: string;
   line?: number;
}

function toDiagramError(error: unknown): DiagramError {
   const { shortMessage, message, line } = (error ?? {}) as {
      shortMessage?: string;
      message?: string;
      line?: number;
   };
   return { message: shortMessage ?? message ?? String(error), line };
}

/** Keeps the last good drawing while the code has a mistake in it. */
export function useMermaidSvg(code: string, isDark: boolean) {
   const id = `mermaid-${React.useId().replace(/[^\w-]/g, '')}`;
   const [svg, setSvg] = React.useState<string | null>(null);
   const [error, setError] = React.useState<DiagramError | null>(null);
   const hasRendered = React.useRef(false);

   React.useEffect(() => {
      if (!code.trim()) {
         setSvg(null);
         setError(null);
         return;
      }
      let isCurrent = true;
      const draw = async () => {
         try {
            const mermaid = await loadMermaid();
            const result = await mermaid.render(id, code, {
               config: { theme: isDark ? 'dark' : 'default' },
            });
            if (!isCurrent) return;
            setSvg(result.svg);
            setError(null);
         } catch (failure) {
            if (isCurrent) setError(toDiagramError(failure));
         }
         hasRendered.current = true;
      };
      const timer = setTimeout(draw, hasRendered.current ? TYPING_PAUSE_MS : 0);
      return () => {
         isCurrent = false;
         clearTimeout(timer);
      };
   }, [code, id, isDark]);

   return { svg, error };
}
