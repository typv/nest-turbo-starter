import type { DrawingScene } from '@/lib/excalidraw-scene';
import { svgSize } from '@/lib/svg-size';
import { loadMermaid } from './use-mermaid-svg';

/** Sharp on dense screens and in print. */
const PNG_SCALE = 2;
/** Browsers give back an empty picture above this. */
const MAX_PNG_SIDE = 8192;

export const mermaidTitle = (code: string) => /^\s*accTitle\s*:\s*(.+)$/m.exec(code)?.[1].trim();

/** Always light, for paper and other programs. */
export async function mermaidToFileSvg(code: string) {
   const mermaid = await loadMermaid();
   const { svg } = await mermaid.render(`file-${crypto.randomUUID()}`, code, {
      config: { theme: 'default' },
   });
   const size = svgSize(svg);
   if (!size) return svg;
   const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
   // Mermaid sizes its drawings in percent, which means nothing outside a page.
   root.setAttribute('width', String(size.width));
   root.setAttribute('height', String(size.height));
   return new XMLSerializer().serializeToString(root);
}

export const toExcalidrawFile = (scene: DrawingScene) =>
   JSON.stringify({
      type: 'excalidraw',
      version: 2,
      source: 'https://excalidraw.com',
      ...scene,
      files: {},
   });

export const svgToDataUrl = (svg: string) =>
   `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export async function svgToPng(svg: string): Promise<Blob> {
   const image = new Image();
   image.src = svgToDataUrl(svg);
   await image.decode();
   const { width, height } = svgSize(svg) ?? { width: image.width, height: image.height };
   const scale = Math.min(PNG_SCALE, MAX_PNG_SIDE / Math.max(width, height));
   const canvas = document.createElement('canvas');
   canvas.width = Math.round(width * scale);
   canvas.height = Math.round(height * scale);
   const context = canvas.getContext('2d');
   if (!context) throw new Error('This browser cannot draw the picture');
   context.fillStyle = '#ffffff';
   context.fillRect(0, 0, canvas.width, canvas.height);
   context.drawImage(image, 0, 0, canvas.width, canvas.height);
   return new Promise((resolve, reject) =>
      canvas.toBlob(
         (blob) => (blob ? resolve(blob) : reject(new Error('The picture is too large'))),
         'image/png'
      )
   );
}
