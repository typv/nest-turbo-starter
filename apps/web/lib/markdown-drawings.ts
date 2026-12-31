const DRAWING_BLOCK = /^([ \t>]*)```excalidraw\n[ \t>]*(\S+)\n[ \t>]*```[ \t]*$/gm;

export function drawingIds(markdown: string) {
   return [...new Set([...markdown.matchAll(DRAWING_BLOCK)].map((match) => match[2]))];
}

/** Outside the app the id of a drawing means nothing, so something else takes its place. */
export function replaceDrawings(markdown: string, replacement: (id: string) => string) {
   return markdown.replace(
      DRAWING_BLOCK,
      (_block, indent: string, id: string) => `${indent}${replacement(id)}`
   );
}
