'use client';

import * as React from 'react';
import { FolderInput, MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   ContextMenu,
   ContextMenuContent,
   ContextMenuItem,
   ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { DriveEntry } from '@/services/documents.service';
import { useTranslations } from 'use-intl';
import type { Translator } from '@/i18n/types';

export interface EntryActions {
   rename: (target: DriveEntry) => void;
   move: (target: DriveEntry) => void;
   togglePin: (target: DriveEntry) => void;
   trash: (target: DriveEntry) => void;
}

function menuItems(target: DriveEntry, actions: EntryActions, t: Translator<'workspace'>) {
   const pinned = target.type === 'document' && target.entry.pinned;
   // The page of a project tab stays where the tab finds it.
   const isFixed = target.type === 'document' && target.entry.purpose === 'architecture';
   return [
      { label: t('renameItem'), icon: Pencil, run: () => actions.rename(target) },
      ...(isFixed
         ? []
         : [{ label: t('moveTo'), icon: FolderInput, run: () => actions.move(target) }]),
      ...(target.type === 'document'
         ? [
              {
                 label: pinned ? t('unpin') : t('pin'),
                 icon: pinned ? PinOff : Pin,
                 run: () => actions.togglePin(target),
              },
           ]
         : []),
      ...(isFixed
         ? []
         : [{ label: t('moveToTrash'), icon: Trash2, run: () => actions.trash(target) }]),
   ];
}

/** The same actions from the “…” button and from a right click on the row. */
export function EntryContextMenu({
   target,
   actions,
   children,
}: {
   target: DriveEntry;
   actions: EntryActions;
   children: React.ReactNode;
}) {
   const t = useTranslations('workspace');

   // Non-modal: a modal menu that opens a dialog leaves the page unclickable.
   return (
      <ContextMenu modal={false}>
         <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
         <ContextMenuContent>
            {menuItems(target, actions, t).map(({ label, icon: Icon, run }) => (
               <ContextMenuItem key={label} onSelect={run}>
                  <Icon className="size-4" />
                  {label}
               </ContextMenuItem>
            ))}
         </ContextMenuContent>
      </ContextMenu>
   );
}

export function EntryMenuButton({
   target,
   actions,
}: {
   target: DriveEntry;
   actions: EntryActions;
}) {
   const t = useTranslations('workspace');

   return (
      <DropdownMenu modal={false}>
         <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7">
               <MoreHorizontal className="size-4" />
               <span className="sr-only">{t('actionsForName', { name: target.entry.name })}</span>
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end">
            {menuItems(target, actions, t).map(({ label, icon: Icon, run }) => (
               <DropdownMenuItem key={label} onSelect={run}>
                  <Icon className="size-4" />
                  {label}
               </DropdownMenuItem>
            ))}
         </DropdownMenuContent>
      </DropdownMenu>
   );
}
