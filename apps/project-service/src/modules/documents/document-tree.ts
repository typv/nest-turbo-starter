/**
 * Pure helpers over the folders of one workspace. Every walk keeps a visited
 * set so corrupted parent links can never loop forever.
 */
export interface TreeFolder {
  id: string;
  parentId?: string | null;
  name: string;
  icon: string;
  deletedAt?: Date | null;
}

export type FolderIndex<T extends TreeFolder = TreeFolder> = Map<string, T>;

export function indexFolders<T extends TreeFolder>(folders: T[]): FolderIndex<T> {
  return new Map(folders.map((folder) => [folder.id, folder]));
}

/** The folder itself followed by its ancestors, nearest first. */
function chain<T extends TreeFolder>(
  folderId: string | null | undefined,
  folders: FolderIndex<T>,
): T[] {
  const visited = new Set<string>();
  const result: T[] = [];
  let current = folderId ? folders.get(folderId) : undefined;
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    result.push(current);
    current = current.parentId ? folders.get(current.parentId) : undefined;
  }
  return result;
}

/** A folder is hidden when it or any ancestor is in the trash. */
export function isHidden(
  folderId: string | null | undefined,
  folders: FolderIndex,
): boolean {
  return chain(folderId, folders).some((folder) => Boolean(folder.deletedAt));
}

export function breadcrumbs(folderId: string | null | undefined, folders: FolderIndex) {
  return chain(folderId, folders)
    .reverse()
    .map(({ id, name, icon }) => ({ id, name, icon }));
}

export function descendantIds(folderId: string, folders: FolderIndex): string[] {
  const children = new Map<string, string[]>();
  for (const folder of folders.values()) {
    if (!folder.parentId) continue;
    children.set(folder.parentId, [...(children.get(folder.parentId) ?? []), folder.id]);
  }

  const visited = new Set([folderId]);
  const queue = [folderId];
  const result: string[] = [];
  while (queue.length > 0) {
    for (const id of children.get(queue.shift()!) ?? []) {
      if (visited.has(id)) continue;
      visited.add(id);
      result.push(id);
      queue.push(id);
    }
  }
  return result;
}

export function wouldCreateCycle(
  folderId: string,
  newParentId: string | null | undefined,
  folders: FolderIndex,
): boolean {
  return chain(newParentId, folders).some((folder) => folder.id === folderId);
}
