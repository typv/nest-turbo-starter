/** Lower case without accents, so "tai lieu" finds "Tài liệu". */
export function foldText(value: string) {
  return (
    value
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      // đ has no decomposition, so it needs its own rule.
      .replace(/đ/gi, 'd')
      .toLowerCase()
  );
}
