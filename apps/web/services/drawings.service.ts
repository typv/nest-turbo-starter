import type { DrawingScene } from '@/lib/excalidraw-scene';
import { apiClient } from './api-client';

export interface Drawing {
   id: string;
   version: number;
   scene: DrawingScene;
}

const path = (documentId: string) => `/documents/${documentId}/drawings`;

export const drawingsService = {
   get(documentId: string, id: string) {
      return apiClient<Drawing>(`${path(documentId)}/${id}`);
   },

   create(documentId: string, scene: DrawingScene) {
      return apiClient<Drawing>(path(documentId), {
         method: 'POST',
         body: JSON.stringify({ scene }),
      });
   },

   update(documentId: string, id: string, scene: DrawingScene, baseVersion: number) {
      return apiClient<Drawing>(`${path(documentId)}/${id}`, {
         method: 'PATCH',
         body: JSON.stringify({ scene, baseVersion }),
      });
   },
};
