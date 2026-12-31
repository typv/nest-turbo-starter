import { storeText } from '../i18n/store-text';

export interface UploadTree {
   files: File[];
   folders: UploadFolder[];
}

export interface UploadFolder extends UploadTree {
   name: string;
}

export interface FolderFailure {
   name: string;
   reason: string;
}

interface TreeUploader {
   /** Answers with the id of the new folder. */
   createFolder: (name: string, parentId: string | null) => Promise<string>;
   addFiles: (files: File[], folderId: string | null) => void;
}

/** Every entry costs requests, so a dropped node_modules must not get through. */
export const MAX_UPLOAD_ENTRIES = 1000;

/** Files the operating system adds to folders on its own. */
const SYSTEM_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

const tooLarge = () => new Error(storeText('folderTooLarge', { max: MAX_UPLOAD_ENTRIES }));

const countEntries = ({ files, folders }: UploadTree): number =>
   folders.reduce((total, folder) => total + 1 + countEntries(folder), files.length);

const readFile = (entry: FileSystemFileEntry) =>
   new Promise<File>((resolve, reject) => entry.file(resolve, reject));

/** A reader hands out the children in batches and ends with an empty one. */
async function readChildren(entry: FileSystemDirectoryEntry) {
   const reader = entry.createReader();
   const children: FileSystemEntry[] = [];
   for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
         reader.readEntries(resolve, reject)
      );
      if (batch.length === 0) return children;
      children.push(...batch);
   }
}

/** Reads what was dropped from the desktop; entries that cannot be read are only counted. */
export async function readDroppedEntries(dropped: FileSystemEntry[]) {
   let seen = 0;
   let unreadable = 0;

   const orSkip = <T>(reading: Promise<T>) =>
      reading.catch(() => {
         unreadable += 1;
         return null;
      });

   const read = async (entries: FileSystemEntry[]): Promise<UploadTree> => {
      const files: File[] = [];
      const folders: UploadFolder[] = [];
      for (const entry of entries) {
         if (entry.isFile && SYSTEM_FILES.has(entry.name)) continue;
         seen += 1;
         if (seen > MAX_UPLOAD_ENTRIES) throw tooLarge();
         if (entry.isDirectory) {
            const children = await orSkip(readChildren(entry as FileSystemDirectoryEntry));
            if (children) folders.push({ name: entry.name, ...(await read(children)) });
         } else {
            const file = await orSkip(readFile(entry as FileSystemFileEntry));
            if (file) files.push(file);
         }
      }
      return { files, folders };
   };

   const tree = await read(dropped);
   return { tree, unreadable };
}

/** Files from a folder picker carry their path; the browser leaves out empty folders. */
export function treeFromPicker(picked: File[]): UploadTree {
   const group = (items: { file: File; parents: string[] }[]): UploadTree => {
      const nested = items.filter(({ parents }) => parents.length > 0);
      return {
         files: items
            .filter(({ file, parents }) => parents.length === 0 && !SYSTEM_FILES.has(file.name))
            .map(({ file }) => file),
         folders: [...new Set(nested.map(({ parents }) => parents[0]))].map((name) => ({
            name,
            ...group(
               nested
                  .filter(({ parents }) => parents[0] === name)
                  .map(({ file, parents }) => ({ file, parents: parents.slice(1) }))
            ),
         })),
      };
   };

   const tree = group(
      picked.map((file) => ({ file, parents: file.webkitRelativePath.split('/').slice(0, -1) }))
   );
   if (countEntries(tree) > MAX_UPLOAD_ENTRIES) throw tooLarge();
   return tree;
}

/**
 * Creates the folders, parents first, and queues the files of each one. A
 * folder that cannot be created is left out with everything inside it.
 */
export async function uploadTree(
   { files, folders }: UploadTree,
   parentId: string | null,
   uploader: TreeUploader
): Promise<FolderFailure[]> {
   if (files.length > 0) uploader.addFiles(files, parentId);

   const failures: FolderFailure[] = [];
   for (const folder of folders) {
      try {
         const id = await uploader.createFolder(folder.name, parentId);
         failures.push(...(await uploadTree(folder, id, uploader)));
      } catch (error) {
         failures.push({
            name: folder.name,
            reason: error instanceof Error ? error.message : storeText('uploadFailed'),
         });
      }
   }
   return failures;
}
