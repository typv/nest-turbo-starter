import { loadLibraryFromBlob } from '@excalidraw/excalidraw';
import type { LibraryItems } from '@excalidraw/excalidraw/types';

/** Files in public/excalidraw-libraries, in the order the library shows them. */
const LIBRARIES = [
   'software-architecture',
   'system-design-components',
   'architecture-diagram-components',
   'software-logos',
   'aws-architecture-icons',
];

async function loadLibrary(name: string): Promise<LibraryItems> {
   try {
      const response = await fetch(`/excalidraw-libraries/${name}.excalidrawlib`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await loadLibraryFromBlob(await response.blob(), 'published');
   } catch (error) {
      // Drawing works without it, so the other libraries still show up.
      console.error(`Could not load the shape library ${name}`, error);
      return [];
   }
}

export async function loadShapes(): Promise<LibraryItems> {
   return (await Promise.all(LIBRARIES.map(loadLibrary))).flat();
}
