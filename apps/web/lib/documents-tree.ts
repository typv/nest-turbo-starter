export type DocumentOrdering = 'name' | 'updatedAt' | 'createdAt';

interface Sortable {
   name: string;
   createdAt: string;
   updatedAt: string;
   pinned?: boolean;
}

/** Returns a new array; newest first for the date orderings. */
export function sortDocuments<T extends Sortable>(
   entries: T[],
   ordering: DocumentOrdering,
   pinToTop: boolean
): T[] {
   return [...entries].sort((a, b) => {
      if (pinToTop && Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      if (ordering === 'name') return a.name.localeCompare(b.name);
      return Date.parse(b[ordering]) - Date.parse(a[ordering]);
   });
}

interface TreeFolder {
   id: string;
   parentId: string | null;
   name: string;
}

export interface FolderOption<T> {
   folder: T;
   depth: number;
   /** True for the moved folder and everything below it. */
   disabled: boolean;
}

/** Depth-first rows for the move dialog. */
export function folderOptions<T extends TreeFolder>(
   folders: T[],
   movingFolderId?: string
): FolderOption<T>[] {
   const children = new Map<string | null, T[]>();
   for (const folder of folders) {
      children.set(folder.parentId, [...(children.get(folder.parentId) ?? []), folder]);
   }

   const result: FolderOption<T>[] = [];
   const visited = new Set<string>();
   const visit = (parentId: string | null, depth: number, disabled: boolean) => {
      const level = [...(children.get(parentId) ?? [])].sort((a, b) =>
         a.name.localeCompare(b.name)
      );
      for (const folder of level) {
         if (visited.has(folder.id)) continue;
         visited.add(folder.id);
         const blocked = disabled || folder.id === movingFolderId;
         result.push({ folder, depth, disabled: blocked });
         visit(folder.id, depth + 1, blocked);
      }
   };
   visit(null, 0, false);
   return result;
}
