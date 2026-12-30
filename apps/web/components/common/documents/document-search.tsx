'use client';

import * as React from 'react';
import Link from 'next/link';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDriveSearch } from '@/hooks/queries/use-documents-query';
import { useDriveRoutes } from '@/hooks/use-drive-routes';
import type { Drive } from '@/lib/drive';
import type { DriveCrumb, DriveItem } from '@/services/documents.service';
import { useTranslations } from 'use-intl';

interface SearchResultsProps {
   drive: Drive;
   query: string;
   onOpenFile: (file: DriveItem) => void;
   onNavigate: () => void;
}

export function SearchResults({ drive, query, onOpenFile, onNavigate }: SearchResultsProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');

   const location = (path: DriveCrumb[]) =>
      [t('documents'), ...path.map((crumb) => crumb.name)].join(' / ');

   const { data, isLoading, isError, error, refetch } = useDriveSearch(drive, query);
   const { routes } = useDriveRoutes(drive);

   if (isError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.searchResults')}
            error={error}
            onRetry={() => refetch()}
         />
      );
   }
   if (isLoading || !data) {
      return <Skeleton className="mx-6 my-4 h-6" />;
   }
   if (data.folders.length + data.items.length === 0) {
      return (
         <p className="px-6 py-10 text-center text-sm text-muted-foreground">
            {t('nothingMatchesQuery', { query })}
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
      <ul aria-label={t('searchResults')}>
         {data.folders.map((folder) => (
            <li key={folder.id}>
               <Link href={routes.folder(folder.id)} className={rowClass} onClick={onNavigate}>
                  {label(folder.icon, folder.name, folder.path)}
               </Link>
            </li>
         ))}
         {data.items.map((item) => (
            <li key={item.id}>
               {item.kind === 'page' ? (
                  <Link href={routes.document(item.id)} className={rowClass}>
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
