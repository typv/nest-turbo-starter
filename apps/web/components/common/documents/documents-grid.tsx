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
import { DocumentCover } from './document-cover';
import { EntryContextMenu, EntryMenuButton } from './documents-item-menu';
import type { DocumentsEntryProps } from './documents-row';
import { useDragEntry, useDropTarget } from './use-document-drag-drop';

export const CARD_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3';
export const CARD_CLASS = cn(
   'relative flex min-w-0 flex-col gap-3 rounded-lg border border-border/60 p-3 hover:bg-sidebar/50'
);
/** The stretched pseudo-element makes the whole card open the entry. */
export const CARD_OPEN_CLASS =
   'block w-full min-w-0 truncate text-left text-sm font-medium outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring';
const GALLERY_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-3';

/** One titled group of cards; renders nothing when the group is empty. */
export function DocumentsGridSection({
   title,
   large = false,
   children,
}: {
   title: string;
   large?: boolean;
   children: React.ReactNode[];
}) {
   const headingId = React.useId();
   if (children.length === 0) return null;

   return (
      <section aria-labelledby={headingId} className="px-6 pt-4">
         <h2 id={headingId} className="pb-2 text-xs font-medium text-muted-foreground">
            {title}
         </h2>
         <ul className={large ? GALLERY_GRID : CARD_GRID}>{children}</ul>
      </section>
   );
}

export function GalleryCard(props: DocumentsEntryProps) {
   return <DocumentsCard {...props} large />;
}

export function DocumentsCard({
   target,
   href,
   onOpen,
   actions,
   drop,
   large = false,
}: DocumentsEntryProps & { large?: boolean }) {
   const { formatDate } = useFormatters();
   const { entry } = target;
   const isFolder = target.type === 'folder';
   const { drag, isDragging } = useDragEntry(target);
   const dropTarget = useDropTarget(entry.id, drop);

   return (
      <EntryContextMenu target={target} actions={actions}>
         <li
            ref={(node) => {
               drag(node);
               if (isFolder) dropTarget.drop(node);
            }}
            className={cn(
               CARD_CLASS,
               isDragging && 'opacity-50',
               isFolder && dropTarget.isOver && 'bg-primary/10 ring-1 ring-inset ring-primary'
            )}
         >
            {large ? (
               <DocumentCover target={target} />
            ) : (
               <span aria-hidden className="text-3xl leading-none">
                  {entry.icon}
               </span>
            )}
            <div
               className={cn('absolute right-2 top-2 z-10', large && 'rounded-md bg-background/80')}
            >
               <EntryMenuButton target={target} actions={actions} />
            </div>
            <div className="flex min-w-0 items-center gap-1.5" title={entry.name}>
               {href ? (
                  <Link href={href} className={CARD_OPEN_CLASS} draggable={false}>
                     {entry.name}
                  </Link>
               ) : (
                  <Button
                     variant="ghost"
                     className={cn(
                        CARD_OPEN_CLASS,
                        'h-auto shrink rounded-none p-0 hover:bg-transparent focus-visible:ring-0'
                     )}
                     onClick={onOpen}
                  >
                     {entry.name}
                  </Button>
               )}
               {isPinned(target) && <Pin className="size-3 shrink-0 text-muted-foreground" />}
            </div>
            <div className="flex h-5 items-center justify-between gap-2 text-xs text-muted-foreground">
               <span className="truncate">
                  {formatDate(parseISO(entry.updatedAt), 'MMM d, yyyy')}
               </span>
               {entry.creator && (
                  <Avatar className="size-5" title={entry.creator.name}>
                     <AvatarImage src={entry.creator.avatarUrl} alt={entry.creator.name} />
                     <AvatarFallback>{entry.creator.name[0]}</AvatarFallback>
                  </Avatar>
               )}
            </div>
         </li>
      </EntryContextMenu>
   );
}

const isPinned = (target: DriveEntry) => target.type === 'document' && target.entry.pinned;
