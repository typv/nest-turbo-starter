import type { Drive } from '@/lib/drive';
import { apiClient } from './api-client';
import { validateAttachment } from './uploads.service';
import { storeText } from '@/i18n/store-text';

export interface DriveCreator {
   id: string;
   name: string;
   avatarUrl?: string;
}

export interface DriveFolder {
   id: string;
   parentId: string | null;
   name: string;
   icon: string;
   createdAt: string;
   updatedAt: string;
   creator: DriveCreator | null;
}

export interface DriveItem {
   id: string;
   folderId: string | null;
   kind: 'page' | 'file';
   /** Set on the page behind the Architecture tab of a project. */
   purpose?: 'architecture' | null;
   name: string;
   icon: string;
   pinned: boolean;
   contentType: string | null;
   fileSize: number | null;
   createdAt: string;
   updatedAt: string;
   creator: DriveCreator | null;
}

export interface DriveCrumb {
   id: string;
   name: string;
   icon: string;
}

export interface DriveListing {
   workspaceId: string;
   projectId: string | null;
   canPurge: boolean;
   breadcrumbs: DriveCrumb[];
   folders: DriveFolder[];
   items: DriveItem[];
}

export interface DrivePage extends DriveItem {
   workspaceId: string;
   /** Null for a document of the workspace drive. */
   projectId: string | null;
   content: string;
   contentVersion: number;
   breadcrumbs: DriveCrumb[];
}

export type DriveEntry =
   | { type: 'folder'; entry: DriveFolder }
   | { type: 'document'; entry: DriveItem };

export type DriveSearchResult = {
   folders: (DriveFolder & { path: DriveCrumb[] })[];
   items: (DriveItem & { path: DriveCrumb[] })[];
};

export type DriveTrash = {
   canPurge: boolean;
   entries: (DriveEntry & { path: DriveCrumb[]; deletedAt: string })[];
};

export interface DriveEntryChanges {
   name?: string;
   icon?: string;
   pinned?: boolean;
   /** New parent folder; null is the root of the same drive. */
   destinationId?: string | null;
}

const json = (body: unknown, method: 'POST' | 'PATCH') => ({ method, body: JSON.stringify(body) });

const entryPath = ({ type, entry }: DriveEntry) =>
   type === 'folder' ? `/documents/folders/${entry.id}` : `/documents/${entry.id}`;

export const documentsService = {
   async browse(drive: Drive, folderId?: string) {
      const listing = await apiClient<DriveListing>('/documents/browse', {
         params: { ...drive, folderId },
      });
      // An older API ignores the project and answers with the shared drive.
      // Private files must never be added there by mistake.
      if (drive.projectId && listing.projectId !== drive.projectId) {
         throw new Error(storeText('projectDocumentsNotAvailable'));
      }
      return listing;
   },

   /** Projects whose private documents the signed-in member can open. */
   listOpenProjects(workspaceId: string) {
      return apiClient<{ projectIds: string[] }>('/documents/projects', {
         params: { workspaceId },
      });
   },

   listFolders(drive: Drive) {
      return apiClient<DriveFolder[]>('/documents/folders', { params: { ...drive } });
   },

   getPage(id: string) {
      return apiClient<DrivePage>(`/documents/${id}`);
   },

   /** The id is null until someone creates the page. */
   findArchitecture(projectId: string) {
      return apiClient<{ documentId: string | null }>('/documents/architecture', {
         params: { projectId },
      });
   },

   /** Returns the page that exists already, if there is one. */
   createArchitecture(payload: { projectId: string; name: string; content: string }) {
      return apiClient<{ documentId: string; created: boolean }>(
         '/documents/architecture',
         json(payload, 'POST')
      );
   },

   createFolder(payload: Drive & { parentId: string | null; name: string; icon?: string }) {
      return apiClient<DriveFolder>('/documents/folders', json(payload, 'POST'));
   },

   createPage(payload: Drive & { folderId: string | null; name: string; icon?: string }) {
      return apiClient<DrivePage>('/documents', json(payload, 'POST'));
   },

   updateEntry(target: DriveEntry, changes: DriveEntryChanges) {
      const { destinationId, ...rest } = changes;
      const parent = target.type === 'folder' ? 'parentId' : 'folderId';
      return apiClient<DriveFolder | DrivePage>(
         entryPath(target),
         json(destinationId === undefined ? rest : { ...rest, [parent]: destinationId }, 'PATCH')
      );
   },

   saveContent(id: string, content: string, baseContentVersion: number) {
      return apiClient<DrivePage>(
         `/documents/${id}`,
         // In the editor a drawing disappears only when someone removes it.
         json({ content, baseContentVersion, allowDrawingRemoval: true }, 'PATCH')
      );
   },

   search(drive: Drive, q: string) {
      return apiClient<DriveSearchResult>('/documents/search', { params: { ...drive, q } });
   },

   listTrash(drive: Drive) {
      return apiClient<DriveTrash>('/documents/trash', { params: { ...drive } });
   },

   restoreEntry(target: DriveEntry) {
      return apiClient<{ success: boolean }>(`${entryPath(target)}/restore`, { method: 'POST' });
   },

   purgeEntry(target: DriveEntry) {
      return apiClient<{ success: boolean }>(`${entryPath(target)}/permanent`, {
         method: 'DELETE',
      });
   },

   getDownloadUrl(id: string) {
      return apiClient<{ downloadUrl: string }>(`/documents/${id}/download`);
   },

   getPreviewUrl(id: string) {
      return apiClient<{ previewUrl: string }>(`/documents/${id}/preview`);
   },

   /** Presign, send the bytes straight to storage, then ask the API to verify them. */
   async uploadFile(drive: Drive, folderId: string | null, file: File) {
      validateAttachment(file);
      const contentType = file.type || 'application/octet-stream';
      const { id, uploadUrl } = await apiClient<{ id: string; uploadUrl: string }>(
         '/documents/files/presign',
         json({ ...drive, folderId, fileName: file.name, contentType, fileSize: file.size }, 'POST')
      );

      const response = await fetch(uploadUrl, {
         method: 'PUT',
         headers: { 'Content-Type': contentType },
         body: file,
      });
      if (!response.ok)
         throw new Error(storeText('fileUploadFailedStatus', { status: response.status }));

      return apiClient<DriveItem>(`/documents/${id}/complete`, { method: 'POST' });
   },

   trashEntry(target: DriveEntry) {
      return apiClient<{ success: boolean }>(entryPath(target), { method: 'DELETE' });
   },
};
