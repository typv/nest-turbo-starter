'use client';

import * as React from 'react';
import Link from 'next/link';
import { parseISO } from 'date-fns';
import { Pin } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useFormatters } from '@/i18n/use-formatters';
import { cn } from '@/lib/utils';
import type { DriveEntry } from '@/services/documents.service';
import { EntryActions, EntryContextMenu, EntryMenuButton } from './documents-item-menu';
import { DropHandlers, useDragEntry, useDropTarget } from './use-document-drag-drop';

export const ROW_GRID =
   'grid grid-cols-[1fr_32px] md:grid-cols-[1fr_110px_110px_32px_32px] items-center gap-2 px-6';

export const ROW_CLASS = 'h-11 border-b border-border/30 text-sm hover:bg-sidebar/50';
export const ROW_LABEL_CLASS = 'flex min-w-0 items-center gap-2 h-full text-left';

/** Shared by the list row and the grid card. */
export interface DocumentsEntryProps {
   target: DriveEntry;
   /** Pages and folders navigate; files call `onOpen` instead. */
   href?: string;
   onOpen?: () => void;
   actions: EntryActions;
   drop: DropHandlers;
}

export function DocumentsRow({ target, href, onOpen, actions, drop }: DocumentsEntryProps) {
   const { formatDate } = useFormatters();
   const day = (value: string) => formatDate(parseISO(value), 'MMM d, yyyy');
   const { entry } = target;
   const pinned = target.type === 'document' && target.entry.pinned;
   const isFolder = target.type === 'folder';
   const { drag, isDragging } = useDragEntry(target);
   const dropTarget = useDropTarget(entry.id, drop);
   const label = (
      <>
         <span aria-hidden className="text-base leading-none">
            {entry.icon}
         </span>
         <span className="truncate font-medium">{entry.name}</span>
         {pinned && <Pin className="size-3 shrink-0 text-muted-foreground" />}
      </>
   );

   return (
      <EntryContextMenu target={target} actions={actions}>
         <li
            ref={(node) => {
               drag(node);
               if (isFolder) dropTarget.drop(node);
            }}
            className={cn(
               ROW_GRID,
               ROW_CLASS,
               isDragging && 'opacity-50',
               isFolder && dropTarget.isOver && 'bg-primary/10 ring-1 ring-inset ring-primary'
            )}
         >
            {href ? (
               <Link href={href} className={ROW_LABEL_CLASS} draggable={false}>
                  {label}
               </Link>
            ) : (
               <Button
                  variant="ghost"
                  className={cn(ROW_LABEL_CLASS, 'justify-start px-0 hover:bg-transparent')}
                  onClick={onOpen}
               >
                  {label}
               </Button>
            )}
            <span className="hidden md:block text-xs text-muted-foreground">
               {day(entry.createdAt)}
            </span>
            <span className="hidden md:block text-xs text-muted-foreground">
               {day(entry.updatedAt)}
            </span>
            <span className="hidden md:block">
               {entry.creator && (
                  <Avatar className="size-5" title={entry.creator.name}>
                     <AvatarImage src={entry.creator.avatarUrl} alt={entry.creator.name} />
                     <AvatarFallback>{entry.creator.name[0]}</AvatarFallback>
                  </Avatar>
               )}
            </span>
            <EntryMenuButton target={target} actions={actions} />
         </li>
      </EntryContextMenu>
   );
}
