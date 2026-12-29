import { useDrag, useDrop } from 'react-dnd';
import { NativeTypes } from 'react-dnd-html5-backend';
import { toast } from 'sonner';
import type { DriveEntry } from '@/services/documents.service';
import { storeText } from '@/i18n/store-text';

const ENTRY = 'drive-entry';

export interface DropHandlers {
   move: (source: DriveEntry, folderId: string | null) => void;
   upload: (files: File[], folderId: string | null) => void;
}

/** Folders dragged from the desktop arrive as entries without content. */
function readableFiles(data: DataTransfer | { files: File[]; items: DataTransferItemList }) {
   const items = Array.from(data.items ?? []);
   const hasDirectory = items.some((item) => item.webkitGetAsEntry?.()?.isDirectory);
   if (hasDirectory) {
      toast.error(storeText('folderUploadNotSupported'));
      return [];
   }
   return Array.from(data.files);
}

export function useDragEntry(entry: DriveEntry) {
   const [{ isDragging }, drag] = useDrag(
      () => ({
         type: ENTRY,
         item: entry,
         collect: (monitor) => ({ isDragging: monitor.isDragging() }),
      }),
      [entry]
   );
   return { isDragging, drag };
}

const parentOf = (source: DriveEntry) =>
   source.type === 'folder' ? source.entry.parentId : source.entry.folderId;

/**
 * Makes an element accept moved entries and desktop files. The server still
 * refuses a folder dropped below itself.
 */
export function useDropTarget(folderId: string | null, handlers: DropHandlers) {
   const [{ isOver }, drop] = useDrop(
      () => ({
         accept: [ENTRY, NativeTypes.FILE],
         canDrop: (item: unknown, monitor) => {
            if (monitor.getItemType() === NativeTypes.FILE) return true;
            const source = item as DriveEntry;
            return source.entry.id !== folderId && parentOf(source) !== folderId;
         },
         drop: (item: unknown, monitor) => {
            if (monitor.didDrop()) return;
            if (monitor.getItemType() !== NativeTypes.FILE) {
               handlers.move(item as DriveEntry, folderId);
               return;
            }
            const files = readableFiles(item as Parameters<typeof readableFiles>[0]);
            if (files.length > 0) handlers.upload(files, folderId);
         },
         collect: (monitor) => ({
            isOver: monitor.isOver({ shallow: true }) && monitor.canDrop(),
         }),
      }),
      [folderId, handlers]
   );
   return { isOver, drop };
}
