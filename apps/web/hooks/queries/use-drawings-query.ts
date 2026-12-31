import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DrawingScene } from '@/lib/excalidraw-scene';
import { type Drawing, drawingsService } from '@/services/drawings.service';
import { drawingKeys } from './keys';

export function useDrawing(documentId: string, id: string | null) {
   return useQuery({
      queryKey: drawingKeys.detail(documentId, id ?? ''),
      queryFn: () => drawingsService.get(documentId, id!),
      enabled: id !== null,
      staleTime: 0,
   });
}

/** Creates the drawing when it is not based on a stored one. */
export function useSaveDrawing(documentId: string) {
   const queryClient = useQueryClient();

   return useMutation({
      mutationFn: ({ scene, base }: { scene: DrawingScene; base: Drawing | null }) =>
         base
            ? drawingsService.update(documentId, base.id, scene, base.version)
            : drawingsService.create(documentId, scene),
      onSuccess: (drawing) =>
         queryClient.setQueryData(drawingKeys.detail(documentId, drawing.id), drawing),
   });
}
