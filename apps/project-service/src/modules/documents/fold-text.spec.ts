import { foldText } from './fold-text';

describe('foldText', () => {
  it.each([
    ['Tài liệu', 'tai lieu'],
    ['Đặc tả', 'dac ta'],
    ['ĐƯỜNG dẫn'.normalize('NFD'), 'duong dan'],
    ['Release 2.0', 'release 2.0'],
  ])('folds %s', (input, expected) => {
    expect(foldText(input)).toBe(expected);
  });
});
