/** Mermaid sizes its drawings in percent, which an image cannot use; the view box is exact. */
export function svgSize(svg: string): { width: number; height: number } | undefined {
   const box = /<svg\b[^>]*?\sviewBox="([^"]+)"/
      .exec(svg)?.[1]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
   if (box?.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) return;
   return { width: Math.ceil(box[2]), height: Math.ceil(box[3]) };
}
