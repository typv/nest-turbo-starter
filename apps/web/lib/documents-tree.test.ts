import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { folderOptions, sortDocuments } from './documents-tree';

const entry = (name: string, updatedAt: string, pinned = false) => ({
   name,
   createdAt: updatedAt,
   updatedAt,
   pinned,
});

describe('document sorting', () => {
   const entries = [
      entry('b', '2026-01-02T00:00:00.000Z'),
      entry('a', '2026-01-01T00:00:00.000Z'),
      entry('c', '2026-01-03T00:00:00.000Z', true),
   ];
   const names = (list: { name: string }[]) => list.map((item) => item.name);

   it('keeps pinned entries first only when asked', () => {
      assert.deepEqual(names(sortDocuments(entries, 'name', true)), ['c', 'a', 'b']);
      assert.deepEqual(names(sortDocuments(entries, 'name', false)), ['a', 'b', 'c']);
   });

   it('orders dates newest first without mutating the input', () => {
      assert.deepEqual(names(sortDocuments(entries, 'updatedAt', false)), ['c', 'b', 'a']);
      assert.deepEqual(names(entries), ['b', 'a', 'c']);
   });
});

describe('move targets', () => {
   const folders = [
      { id: '3', parentId: '2', name: 'grandchild' },
      { id: '1', parentId: null, name: 'top' },
      { id: '4', parentId: null, name: 'other' },
      { id: '2', parentId: '1', name: 'child' },
   ];

   it('lists the tree depth first and blocks the moved subtree', () => {
      const options = folderOptions(folders, '2').map((option) => [
         option.folder.name,
         option.depth,
         option.disabled,
      ]);
      assert.deepEqual(options, [
         ['other', 0, false],
         ['top', 0, false],
         ['child', 1, true],
         ['grandchild', 2, true],
      ]);
   });
});
