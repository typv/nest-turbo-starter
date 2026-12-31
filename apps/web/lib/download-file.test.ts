import assert from 'node:assert/strict';
import test from 'node:test';
import { toFileName } from './download-file';

test('keeps Vietnamese names readable', () => {
   assert.equal(toFileName('Kiến trúc PM (Circle)', 'pdf'), 'Kiến trúc PM (Circle).pdf');
});

test('drops what file systems do not take', () => {
   assert.equal(toFileName(' ../a:b*c?\n"d" ', 'md'), 'a b c d.md');
   assert.equal(toFileName('///', 'svg'), 'untitled.svg');
});
