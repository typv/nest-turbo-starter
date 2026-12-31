'use client';

import * as React from 'react';
import { Excalidraw, FONT_FAMILY } from '@excalidraw/excalidraw';
import type { ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types';
import '@excalidraw/excalidraw/index.css';
import { type DrawingScene, sceneFingerprint, toStoredScene } from '@/lib/excalidraw-scene';
import { loadShapes } from './excalidraw-shapes';

export interface CanvasSnapshot {
   scene: DrawingScene;
   hasImages: boolean;
   isChanged: boolean;
}

export interface ExcalidrawCanvasProps {
   scene: DrawingScene | null;
   isDark: boolean;
   /** Always holds the drawing as it is now; null until the canvas is ready. */
   snapshotRef: React.RefObject<(() => CanvasSnapshot) | null>;
}

/** Loaded on demand: importing this file brings in the whole drawing library. */
export default function ExcalidrawCanvas({ scene, isDark, snapshotRef }: ExcalidrawCanvasProps) {
   const original = React.useRef<string | null>(null);
   const [initialData] = React.useState(
      () =>
         ({
            elements: scene?.elements,
            appState: {
               ...scene?.appState,
               // The hand-drawn default font has no Vietnamese letters.
               currentItemFontFamily: FONT_FAMILY.Nunito,
            },
            scrollToContent: true,
            libraryItems: loadShapes(),
         }) as ExcalidrawInitialDataState
   );

   return (
      <Excalidraw
         initialData={initialData}
         theme={isDark ? 'dark' : 'light'}
         autoFocus
         UIOptions={{
            tools: { image: false },
            canvasActions: { saveToActiveFile: false, toggleTheme: false },
         }}
         onChange={(elements, appState) => {
            if (appState.isLoading) return;
            const { scene: current, hasImages } = toStoredScene(elements, appState);
            // Opening a drawing already touches it, so the first report is the original.
            original.current ??= sceneFingerprint(current);
            snapshotRef.current = () => ({
               scene: current as unknown as DrawingScene,
               hasImages,
               isChanged: hasImages || sceneFingerprint(current) !== original.current,
            });
         }}
      />
   );
}
