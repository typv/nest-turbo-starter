/** The ids in the ```excalidraw blocks of a page. */
export function drawingIds(content: string): string[] {
  const blocks = content.matchAll(
    /^[ \t>]*(`{3,}|~{3,})[ \t]*excalidraw[ \t]*\r?\n[ \t>]*([\w-]+)/gm,
  );
  return [...new Set([...blocks].map((block) => block[2]))];
}

export function removedDrawings(before: string, after: string): string[] {
  const kept = new Set(drawingIds(after));
  return drawingIds(before).filter((id) => !kept.has(id));
}
