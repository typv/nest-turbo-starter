import { apiClient } from './api-client';
import { storeText } from '@/i18n/store-text';

export type UploadTarget =
   | { issueIdentifier: string; projectId?: never }
   | { projectId: string; issueIdentifier?: never };

export interface FileAttachment {
   id: string;
   workspaceId: string;
   teamId: string;
   issueIdentifier: string | null;
   projectId: string | null;
   uploaderId: string;
   fileName: string;
   contentType: string;
   fileSize: number;
   fileKey: string;
   fileUrl: string;
   status: 'pending' | 'completed';
   createdAt: string;
   completedAt: string | null;
}

interface PresignedUpload extends FileAttachment {
   uploadUrl: string;
}

export const MAX_ATTACHMENT_SIZE = 25 * 1024 * 1024;

export function validateAttachment(file: File) {
   if (!file.name.trim()) {
      throw new Error(storeText('fileNameRequired'));
   }
   if (file.size < 1) {
      throw new Error(storeText('emptyFilesCannotBeUploaded'));
   }
   if (file.size > MAX_ATTACHMENT_SIZE) {
      throw new Error(storeText('filesMustBeSmaller'));
   }
}

export const uploadsService = {
   async getAttachments(target: UploadTarget): Promise<FileAttachment[]> {
      return apiClient<FileAttachment[]>('/uploads', { params: target });
   },

   async getDownloadUrl(id: string): Promise<string> {
      const result = await apiClient<{ downloadUrl: string }>(`/uploads/${id}/download`);
      return result.downloadUrl;
   },

   async upload(target: UploadTarget, file: File): Promise<FileAttachment> {
      validateAttachment(file);

      const presigned = await apiClient<PresignedUpload>('/uploads/presign', {
         method: 'POST',
         body: JSON.stringify({
            ...target,
            fileName: file.name,
            contentType: file.type || 'application/octet-stream',
            fileSize: file.size,
         }),
      });

      const uploadResponse = await fetch(presigned.uploadUrl, {
         method: 'PUT',
         headers: {
            'Content-Type': file.type || 'application/octet-stream',
         },
         body: file,
      });

      if (!uploadResponse.ok) {
         throw new Error(storeText('fileUploadFailedStatus', { status: uploadResponse.status }));
      }

      return apiClient<FileAttachment>(`/uploads/${presigned.id}/complete`, {
         method: 'POST',
      });
   },
};
