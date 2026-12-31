'use client';

import * as React from 'react';
import type { DrawingScene } from '@/lib/excalidraw-scene';
import { loadExcalidraw } from './excalidraw-library';

type LibraryElements = Parameters<typeof import('@excalidraw/excalidraw').restoreElements>[0];

export async function drawingToSvg(scene: DrawingScene, isDark: boolean) {
   const { exportToSvg, getNonDeletedElements, restoreElements } = await loadExcalidraw();
   const elements = restoreElements(scene.elements as unknown as LibraryElements, null);
   const element = await exportToSvg({
      elements: getNonDeletedElements(elements),
      appState: { ...scene.appState, exportBackground: true, exportWithDarkMode: isDark },
      files: null,
      exportPadding: 16,
   });
   return new XMLSerializer().serializeToString(element);
}

/** The drawing as a picture with its fonts inside; null while it is being made. */
export function useDrawingSvg(scene: DrawingScene | undefined, isDark: boolean) {
   const [svg, setSvg] = React.useState<string | null>(null);
   const [hasFailed, setHasFailed] = React.useState(false);
   const [attempt, setAttempt] = React.useState(0);

   React.useEffect(() => {
      if (!scene?.elements.length) {
         setSvg(null);
         return;
      }
      let isCurrent = true;
      const draw = async () => {
         try {
            const picture = await drawingToSvg(scene, isDark);
            if (!isCurrent) return;
            setSvg(picture);
            setHasFailed(false);
         } catch (error) {
            console.error('Could not show the drawing', error);
            if (isCurrent) setHasFailed(true);
         }
      };
      void draw();
      return () => {
         isCurrent = false;
      };
   }, [scene, isDark, attempt]);

   return { svg, hasFailed, retry: () => setAttempt((value) => value + 1) };
}
