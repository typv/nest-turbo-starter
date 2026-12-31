declare global {
   interface Window {
      EXCALIDRAW_ASSET_PATH?: string | string[];
   }
}

let loading: Promise<typeof import('@excalidraw/excalidraw')> | null = null;

/** Fonts come from our own site; see scripts/copy-excalidraw-fonts.mjs. */
export function setExcalidrawFontPath() {
   window.EXCALIDRAW_ASSET_PATH = '/excalidraw/';
}

export function loadExcalidraw() {
   setExcalidrawFontPath();
   loading ??= import('@excalidraw/excalidraw').catch((error) => {
      loading = null;
      throw error;
   });
   return loading;
}
