import { cpSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Serves the drawing fonts from our own site; Excalidraw would load them from a public CDN.
const library = dirname(createRequire(import.meta.url).resolve('@excalidraw/excalidraw'));
const target = fileURLToPath(new URL('../public/excalidraw/fonts', import.meta.url));

rmSync(target, { recursive: true, force: true });
cpSync(join(library, 'fonts'), target, {
   recursive: true,
   // 12 MB of Chinese characters.
   filter: (source) => basename(source) !== 'Xiaolai',
});
