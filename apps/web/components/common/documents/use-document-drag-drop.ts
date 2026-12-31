import { useDrag, useDrop } from 'react-dnd';
import { NativeTypes } from 'react-dnd-html5-backend';
import type { DriveEntry } from '@/services/documents.service';

const ENTRY = 'drive-entry';

export interface DropHandlers {
   move: (source: DriveEntry, folderId: string | null) => void;
   upload: (files: File[], folderId: string | null) => void;
   /** Takes a drop that has at least one folder. */
   uploadEntries: (entries: FileSystemEntry[], folderId: string | null) => void;
}

interface DesktopDrop {
   files: File[];
   items: DataTransferItemList;
}

/** The browser empties the items after the drop event, so call this during the event. */
const droppedEntries = ({ items }: DesktopDrop) =>
   Array.from(items ?? []).flatMap((item) => item.webkitGetAsEntry?.() ?? []);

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
            const dropped = item as DesktopDrop;
            const entries = droppedEntries(dropped);
            if (entries.some((entry) => entry.isDirectory)) {
               handlers.uploadEntries(entries, folderId);
            } else if (dropped.files.length > 0) {
               handlers.upload(dropped.files, folderId);
            }
         },
         collect: (monitor) => ({
            isOver: monitor.isOver({ shallow: true }) && monitor.canDrop(),
         }),
      }),
      [folderId, handlers]
   );
   return { isOver, drop };
}
