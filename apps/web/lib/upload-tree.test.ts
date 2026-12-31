import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
   MAX_UPLOAD_ENTRIES,
   readDroppedEntries,
   treeFromPicker,
   uploadTree,
   type UploadTree,
} from './upload-tree';

const picked = (path: string) =>
   ({ name: path.split('/').pop(), webkitRelativePath: path }) as File;

const fileEntry = (name: string, readable = true) =>
   ({
      name,
      isFile: true,
      isDirectory: false,
      file: (resolve: (file: File) => void, reject: (error: Error) => void) =>
         readable ? resolve({ name } as File) : reject(new Error('denied')),
   }) as unknown as FileSystemEntry;

/** Like Chrome, hands out at most 100 children per read. */
const folderEntry = (name: string, children: FileSystemEntry[], readable = true) =>
   ({
      name,
      isFile: false,
      isDirectory: true,
      createReader: () => {
         let position = 0;
         return {
            readEntries: (
               resolve: (entries: FileSystemEntry[]) => void,
               reject: (error: Error) => void
            ) => {
               if (!readable) return reject(new Error('denied'));
               const batch = children.slice(position, position + 100);
               position += batch.length;
               resolve(batch);
            },
         };
      },
   }) as unknown as FileSystemEntry;

/** The tree as plain names, so it can be compared. */
const names = (tree: UploadTree): unknown => ({
   files: tree.files.map((file) => file.name),
   folders: Object.fromEntries(tree.folders.map((folder) => [folder.name, names(folder)])),
});

describe('dropped entries', () => {
   it('keeps nested and empty folders and skips system files', async () => {
      const { tree, unreadable } = await readDroppedEntries([
         fileEntry('loose.txt'),
         folderEntry('Docs', [
            fileEntry('.DS_Store'),
            fileEntry('a.pdf'),
            folderEntry('Empty', []),
            folderEntry('Deep', [fileEntry('b.pdf')]),
         ]),
      ]);

      assert.equal(unreadable, 0);
      assert.deepEqual(names(tree), {
         files: ['loose.txt'],
         folders: {
            Docs: {
               files: ['a.pdf'],
               folders: {
                  Empty: { files: [], folders: {} },
                  Deep: { files: ['b.pdf'], folders: {} },
               },
            },
         },
      });
   });

   it('reads folders that the browser lists in several batches', async () => {
      const children = Array.from({ length: 250 }, (_, index) => fileEntry(`${index}.txt`));
      const { tree } = await readDroppedEntries([folderEntry('Many', children)]);
      assert.equal(tree.folders[0].files.length, 250);
   });

   it('skips what cannot be read and keeps the rest', async () => {
      const { tree, unreadable } = await readDroppedEntries([
         folderEntry('Docs', [fileEntry('locked.txt', false), fileEntry('a.txt')]),
         folderEntry('Locked', [], false),
      ]);
      assert.equal(unreadable, 2);
      assert.deepEqual(names(tree), {
         files: [],
         folders: { Docs: { files: ['a.txt'], folders: {} } },
      });
   });

   it('refuses more entries than one upload may have', async () => {
      const children = Array.from({ length: MAX_UPLOAD_ENTRIES }, (_, index) =>
         fileEntry(`${index}.txt`)
      );
      await assert.rejects(readDroppedEntries([folderEntry('Huge', children)]), /folderTooLarge/);
   });
});

describe('picked folder', () => {
   it('rebuilds the tree from relative paths', () => {
      const tree = treeFromPicker(
         ['Docs/a.pdf', 'Docs/.DS_Store', 'Docs/Deep/Er/b.pdf', 'Docs/Deep/c.pdf'].map(picked)
      );
      assert.deepEqual(names(tree), {
         files: [],
         folders: {
            Docs: {
               files: ['a.pdf'],
               folders: {
                  Deep: {
                     files: ['c.pdf'],
                     folders: { Er: { files: ['b.pdf'], folders: {} } },
                  },
               },
            },
         },
      });
   });

   it('refuses more entries than one upload may have', () => {
      const files = Array.from({ length: MAX_UPLOAD_ENTRIES }, (_, index) =>
         picked(`Huge/${index}.txt`)
      );
      assert.throws(() => treeFromPicker(files), /folderTooLarge/);
   });
});

describe('uploading a tree', () => {
   it('creates parents first and queues files into the created folders', async () => {
      const log: string[] = [];
      const tree = treeFromPicker(['Docs/a.pdf', 'Docs/Deep/b.pdf'].map(picked));
      const failures = await uploadTree(tree, 'root', {
         createFolder: async (name, parentId) => {
            log.push(`create ${name} in ${parentId}`);
            return `${name}-id`;
         },
         addFiles: (files, folderId) =>
            log.push(`queue ${files.map((file) => file.name)} in ${folderId}`),
      });

      assert.deepEqual(failures, []);
      assert.deepEqual(log, [
         'create Docs in root',
         'queue a.pdf in Docs-id',
         'create Deep in Docs-id',
         'queue b.pdf in Deep-id',
      ]);
   });

   it('reports a folder that fails and still uploads its siblings', async () => {
      const queued: string[] = [];
      const tree = treeFromPicker(
         ['Docs/Bad/a.pdf', 'Docs/Bad/In/b.pdf', 'Docs/Good/c.pdf'].map(picked)
      );
      const failures = await uploadTree(tree, null, {
         createFolder: async (name) => {
            if (name === 'Bad') throw new Error('refused');
            return name;
         },
         addFiles: (files) => queued.push(...files.map((file) => file.name)),
      });

      assert.deepEqual(failures, [{ name: 'Bad', reason: 'refused' }]);
      assert.deepEqual(queued, ['c.pdf']);
   });
});
