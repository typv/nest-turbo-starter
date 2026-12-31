import type { Editor } from '@tiptap/react';
import type { Translator } from '@/i18n/types';
import {
   mermaidTitle,
   mermaidToFileSvg,
   svgToDataUrl,
   toExcalidrawFile,
} from '@/components/common/editor/diagrams/diagram-files';
import { drawingToSvg } from '@/components/common/editor/diagrams/use-drawing-svg';
import { downloadFile, toFileName } from '@/lib/download-file';
import type { DrawingScene } from '@/lib/excalidraw-scene';
import { drawingIds, replaceDrawings } from '@/lib/markdown-drawings';
import { ApiError } from '@/services/api-client';
import { drawingsService } from '@/services/drawings.service';

export interface ExportedPage {
   documentId: string;
   title: string;
   editor: Editor;
   t: Translator<'diagrams'>;
}

const STYLES = `
   @page { margin: 16mm; }
   body { max-width: 52rem; margin: 2rem auto; padding: 0 1rem; color: #18181b; background: #fff;
      font: 15px/1.65 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
   h1, h2, h3, h4 { line-height: 1.3; margin: 1.5em 0 0.5em; break-after: avoid; }
   blockquote { margin: 1em 0; padding-left: 1em; border-left: 3px solid #d4d4d8; color: #52525b; }
   table { width: calc(100% - 1px); border-collapse: collapse; margin: 1em 0; font-size: 14px; }
   th, td { border: 1px solid #d4d4d8; padding: 0.4em 0.6em; text-align: left; vertical-align: top; }
   th { background: #f4f4f5; }
   th p, td p, li p { margin: 0; }
   tr, figure { break-inside: avoid; }
   code { background: #f4f4f5; border-radius: 4px; padding: 0.1em 0.3em; font-size: 0.9em; }
   pre { background: #f4f4f5; border-radius: 8px; padding: 0.8em 1em; white-space: pre-wrap; }
   pre code { padding: 0; }
   figure { margin: 1.2em 0; text-align: center; }
   img { width: auto; height: auto; max-width: 100%; }
   ul[data-type='taskList'] { list-style: none; padding-left: 0; }
   ul[data-type='taskList'] li { display: flex; gap: 0.5em; }
   @media print {
      body { max-width: none; margin: 0; padding: 0; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      img { max-height: 230mm; }
   }
`;

/** Null when the drawing is gone, which the page itself reports too. */
async function loadScene(documentId: string, id: string): Promise<DrawingScene | null> {
   try {
      return (await drawingsService.get(documentId, id)).scene;
   } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
   }
}

/** The page as one file: the pictures are inside, and nothing in it can run. */
async function toHtml({ documentId, title, editor, t }: ExportedPage) {
   const page = document.implementation.createHTMLDocument(title);
   page.documentElement.lang = document.documentElement.lang;
   page.head.insertAdjacentHTML(
      'afterbegin',
      `<meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">`
   );
   const style = page.createElement('style');
   style.textContent = STYLES;
   page.head.append(style);
   // Only what the editor knows how to show gets through its own HTML.
   page.body.innerHTML = editor.getHTML();
   const heading = page.createElement('h1');
   heading.textContent = title;
   page.body.prepend(heading);

   const picture = (svg: string, alt: string) => {
      const figure = page.createElement('figure');
      const image = page.createElement('img');
      image.src = svgToDataUrl(svg);
      image.alt = alt;
      figure.append(image);
      return figure;
   };

   for (const code of page.querySelectorAll('pre > code.language-mermaid')) {
      const source = code.textContent ?? '';
      try {
         const svg = await mermaidToFileSvg(source);
         code.parentElement!.replaceWith(picture(svg, mermaidTitle(source) ?? t('mermaidDiagram')));
      } catch {
         // A diagram with a mistake in it stays readable as code.
      }
   }
   for (const code of page.querySelectorAll('pre > code.language-excalidraw')) {
      const id = code.textContent?.trim();
      const scene = id ? await loadScene(documentId, id) : null;
      const note = page.createElement('p');
      note.textContent = scene ? t('emptyDrawing') : t('drawingNotFound');
      code.parentElement!.replaceWith(
         scene?.elements.length ? picture(await drawingToSvg(scene, false), t('drawing')) : note
      );
   }
   return `<!DOCTYPE html>\n${page.documentElement.outerHTML}`;
}

export async function downloadHtml(page: ExportedPage) {
   downloadFile(await toHtml(page), 'text/html', toFileName(page.title, 'html'));
}

/** The browser makes the PDF, so its text can be searched and its pictures stay sharp. */
export async function printPage(page: ExportedPage) {
   const html = await toHtml(page);
   const frame = document.createElement('iframe');
   frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
   frame.setAttribute('aria-hidden', 'true');
   frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
   frame.srcdoc = html;
   await new Promise((resolve) => {
      frame.onload = resolve;
      document.body.append(frame);
   });
   // Browsers name the PDF after the tab.
   const tabTitle = document.title;
   document.title = page.title;
   const target = frame.contentWindow!;
   target.addEventListener('afterprint', () => {
      document.title = tabTitle;
      frame.remove();
   });
   target.focus();
   target.print();
}

/** One .md file, or a .zip with the drawings next to it when the page has any. */
export async function downloadMarkdown({ documentId, title, editor, t }: ExportedPage) {
   const { markdown } = editor.storage as unknown as { markdown: { getMarkdown: () => string } };
   const content = markdown.getMarkdown();
   const files: Record<string, string> = {};
   const names = new Map<string, string>();
   for (const [index, id] of drawingIds(content).entries()) {
      const scene = await loadScene(documentId, id);
      if (!scene?.elements.length) continue;
      const name = `images/drawing-${index + 1}`;
      names.set(id, `${name}.svg`);
      files[`${name}.svg`] = await drawingToSvg(scene, false);
      files[`${name}.excalidraw`] = toExcalidrawFile(scene);
   }
   const text = `# ${title}\n\n${replaceDrawings(content, (id) =>
      names.has(id) ? `![${t('drawing')}](${names.get(id)})` : `*${t('drawingNotFound')}*`
   )}\n`;

   if (names.size === 0) {
      downloadFile(text, 'text/markdown', toFileName(title, 'md'));
      return;
   }
   const { strToU8, zipSync } = await import('fflate');
   const entries = Object.entries({ [toFileName(title, 'md')]: text, ...files });
   const zip = zipSync(Object.fromEntries(entries.map(([name, body]) => [name, strToU8(body)])));
   downloadFile(zip as Uint8Array<ArrayBuffer>, 'application/zip', toFileName(title, 'zip'));
}
