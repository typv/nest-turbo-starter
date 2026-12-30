/** Lower case without accents, so that "he thong" finds "Hệ thống". */
export const foldText = (text: string) =>
   text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd');

/** Whether every word of the search is somewhere in the text. */
export function matchesSearch(text: string, search: string) {
   const folded = foldText(text);
   return foldText(search)
      .split(/\s+/)
      .every((word) => folded.includes(word));
}
