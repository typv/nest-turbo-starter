'use client';

import * as React from 'react';
import Link from 'next/link';
import {
   Breadcrumb,
   BreadcrumbItem,
   BreadcrumbLink,
   BreadcrumbList,
   BreadcrumbPage,
   BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { type Drive, driveRoutes } from '@/lib/drive';
import { cn } from '@/lib/utils';
import type { DriveCrumb } from '@/services/documents.service';
import { DropHandlers, useDropTarget } from './use-document-drag-drop';
import { useTranslations } from 'use-intl';

/** Dropping onto a crumb moves the entry back up the tree. */
function DroppableCrumb({
   folderId,
   drop,
   children,
}: {
   folderId: string | null;
   drop: DropHandlers;
   children: React.ReactNode;
}) {
   const target = useDropTarget(folderId, drop);
   return (
      <span
         ref={(node) => {
            target.drop(node);
         }}
         className={cn('rounded px-1', target.isOver && 'bg-primary/10 ring-1 ring-primary')}
      >
         {children}
      </span>
   );
}

interface DocumentsBreadcrumbsProps {
   drive: Drive;
   crumbs: DriveCrumb[];
   /** Label of the current page; without it the last folder is the current one. */
   current?: string;
   /** Makes ancestor folders accept drops; only inside a DndProvider. */
   drop?: DropHandlers;
}

export function DocumentsBreadcrumbs({ drive, crumbs, current, drop }: DocumentsBreadcrumbsProps) {
   const t = useTranslations('workspace');

   const routes = driveRoutes(drive);
   const items = [
      {
         key: 'root',
         folderId: null as string | null,
         label: t('documents'),
         href: routes.root,
      },
      ...crumbs.map((crumb) => ({
         key: crumb.id,
         folderId: crumb.id as string | null,
         label: crumb.name,
         href: routes.folder(crumb.id),
      })),
      ...(current ? [{ key: 'current', folderId: null, label: current, href: '' }] : []),
   ];

   return (
      <Breadcrumb>
         <BreadcrumbList>
            {items.map((item, index) => (
               <React.Fragment key={item.key}>
                  {index > 0 && <BreadcrumbSeparator />}
                  <BreadcrumbItem>
                     {index === items.length - 1 ? (
                        <BreadcrumbPage className="max-w-60 truncate">{item.label}</BreadcrumbPage>
                     ) : (
                        (() => {
                           const link = (
                              <BreadcrumbLink asChild>
                                 <Link href={item.href} className="max-w-40 truncate">
                                    {item.label}
                                 </Link>
                              </BreadcrumbLink>
                           );
                           return drop ? (
                              <DroppableCrumb folderId={item.folderId} drop={drop}>
                                 {link}
                              </DroppableCrumb>
                           ) : (
                              link
                           );
                        })()
                     )}
                  </BreadcrumbItem>
               </React.Fragment>
            ))}
         </BreadcrumbList>
      </Breadcrumb>
   );
}
