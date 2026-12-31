/** The part of an Excalidraw element that saving looks at. */
interface SceneElement {
   id: string;
   type: string;
   version: number;
   isDeleted?: boolean;
}

export interface DrawingScene<T = Record<string, unknown>> {
   elements: T[];
   appState: { viewBackgroundColor?: string };
}

/** The API refuses longer drawings. */
export const MAX_SCENE_LENGTH = 1_000_000;

/** What gets stored: no erased elements, no images, nothing about the person drawing. */
export function toStoredScene<T extends SceneElement>(
   elements: readonly T[],
   appState: { viewBackgroundColor?: string }
): { scene: DrawingScene<T>; hasImages: boolean } {
   const visible = elements.filter((element) => !element.isDeleted);
   const kept = visible.filter((element) => element.type !== 'image');
   const { viewBackgroundColor } = appState;
   return {
      scene: { elements: kept, appState: viewBackgroundColor ? { viewBackgroundColor } : {} },
      hasImages: kept.length < visible.length,
   };
}

export const isTooLarge = (scene: DrawingScene<unknown>) =>
   JSON.stringify(scene).length > MAX_SCENE_LENGTH;

/** Equal for two moments of a drawing exactly when nothing was changed in between. */
export function sceneFingerprint({ elements, appState }: DrawingScene<SceneElement>) {
   return JSON.stringify([
      appState.viewBackgroundColor,
      ...elements.map(({ id, version }) => [id, version]),
   ]);
}
