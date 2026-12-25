'use client';

import * as React from 'react';
import Link from 'next/link';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { useDriveSearch } from '@/hooks/queries/use-documents-query';
import type { DriveCrumb, DriveItem } from '@/services/documents.service';

interface SearchResultsProps {
   orgId: string;
   query: string;
   onOpenFile: (file: DriveItem) => void;
   onNavigate: () => void;
}

const location = (path: DriveCrumb[]) =>
   ['Documents', ...path.map((crumb) => crumb.name)].join(' / ');

export function SearchResults({ orgId, query, onOpenFile, onNavigate }: SearchResultsProps) {
   const { data, isLoading, isError, error, refetch } = useDriveSearch(orgId, query);

   if (isError) {
      return <QueryErrorState subject="search results" error={error} onRetry={() => refetch()} />;
   }
   if (isLoading || !data) {
      return <Skeleton className="mx-6 my-4 h-6" />;
   }
   if (data.folders.length + data.items.length === 0) {
      return (
         <p className="px-6 py-10 text-center text-sm text-muted-foreground">
            Nothing matches “{query}”.
         </p>
      );
   }

   const rowClass =
      'flex h-12 w-full items-center gap-3 border-b border-border/30 px-6 text-left text-sm hover:bg-sidebar/50';
   const label = (icon: string, name: string, path: DriveCrumb[]) => (
      <>
         <span aria-hidden>{icon}</span>
         <span className="min-w-0">
            <span className="block truncate font-medium">{name}</span>
            <span className="block truncate text-xs text-muted-foreground">{location(path)}</span>
         </span>
      </>
   );

   return (
      <ul aria-label="Search results">
         {data.folders.map((folder) => (
            <li key={folder.id}>
               <Link
                  href={ROUTES.WORKSPACE.DOCUMENT_FOLDER(orgId, folder.id)}
                  className={rowClass}
                  onClick={onNavigate}
               >
                  {label(folder.icon, folder.name, folder.path)}
               </Link>
            </li>
         ))}
         {data.items.map((item) => (
            <li key={item.id}>
               {item.kind === 'page' ? (
                  <Link href={ROUTES.WORKSPACE.DOCUMENT(orgId, item.id)} className={rowClass}>
                     {label(item.icon, item.name, item.path)}
                  </Link>
               ) : (
                  <Button
                     variant="ghost"
                     className={`${rowClass} justify-start rounded-none font-normal`}
                     onClick={() => onOpenFile(item)}
                  >
                     {label(item.icon, item.name, item.path)}
                  </Button>
               )}
            </li>
         ))}
      </ul>
   );
}
