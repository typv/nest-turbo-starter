import type { DocumentFolder, TeamDocument } from '../../data-access';

export function toFolderView<C>(folder: DocumentFolder, creators: Map<string, C>) {
  return {
    id: folder.id,
    parentId: folder.parentId ?? null,
    name: folder.name,
    icon: folder.icon,
    createdAt: folder.createdAt.toISOString(),
    updatedAt: folder.updatedAt.toISOString(),
    creator: (folder.creatorId && creators.get(folder.creatorId)) || null,
  };
}

/** Listing shape. Storage keys and page content are deliberately left out. */
export function toItemView<C>(document: TeamDocument, creators: Map<string, C>) {
  return {
    id: document.id,
    folderId: document.folderId ?? null,
    kind: document.kind,
    purpose: document.purpose ?? null,
    name: document.name,
    icon: document.icon,
    pinned: document.pinned,
    contentType: document.contentType ?? null,
    fileSize: document.fileSize ?? null,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
    creator: creators.get(document.creatorId) ?? null,
  };
}
