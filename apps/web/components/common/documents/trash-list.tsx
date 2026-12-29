'use client';

import * as React from 'react';
import { format, parseISO } from 'date-fns';
import { RotateCcw, Trash2 } from 'lucide-react';
import QueryErrorState from '@/components/common/query-error-state';
import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
   useDriveTrash,
   usePurgeDriveEntry,
   useRestoreDriveEntry,
} from '@/hooks/queries/use-documents-query';
import type { Drive } from '@/lib/drive';
import { ApiError } from '@/services/api-client';
import type { DriveEntry } from '@/services/documents.service';
import { DocumentsBreadcrumbs } from './documents-breadcrumbs';
import { PrivateDocumentsNotice } from './private-documents-notice';

export default function TrashList({ drive }: { drive: Drive }) {
   const { data, isLoading, isError, error, refetch } = useDriveTrash(drive);
   const restore = useRestoreDriveEntry();
   const purge = usePurgeDriveEntry();
   const [pending, setPending] = React.useState<DriveEntry | null>(null);
   const busy = restore.isPending || purge.isPending;

   if (error instanceof ApiError && error.status === 403) return <PrivateDocumentsNotice />;
   if (isError) {
      return <QueryErrorState subject="trash" error={error} onRetry={() => refetch()} />;
   }

   return (
      <div className="w-full min-h-full">
         <div className="px-6 py-2 border-b border-border/50">
            <DocumentsBreadcrumbs drive={drive} crumbs={[]} current="Trash" />
         </div>

         {isLoading || !data ? (
            <Skeleton className="mx-6 my-4 h-6" />
         ) : data.entries.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">
               The trash is empty.
            </p>
         ) : (
            <ul>
               {data.entries.map((row) => (
                  <li
                     key={row.entry.id}
                     className="flex min-h-12 items-center gap-3 border-b border-border/30 px-6 py-1.5 text-sm"
                  >
                     <span aria-hidden>{row.entry.icon}</span>
                     <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{row.entry.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                           {['Documents', ...row.path.map((crumb) => crumb.name)].join(' / ')}
                           {' · deleted '}
                           {format(parseISO(row.deletedAt), 'MMM d, yyyy')}
                        </span>
                     </span>
                     <Button
                        size="xs"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => restore.mutate(row)}
                     >
                        <RotateCcw className="size-3.5" />
                        Restore
                     </Button>
                     {data.canPurge && (
                        <Button
                           size="xs"
                           variant="ghost"
                           disabled={busy}
                           className="text-destructive"
                           onClick={() => setPending(row)}
                        >
                           <Trash2 className="size-3.5" />
                           <span className="hidden sm:inline">Delete forever</span>
                           <span className="sr-only sm:hidden">Delete forever</span>
                        </Button>
                     )}
                  </li>
               ))}
            </ul>
         )}

         <AlertDialog open={Boolean(pending)} onOpenChange={(open) => !open && setPending(null)}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>Delete “{pending?.entry.name}” forever?</AlertDialogTitle>
                  <AlertDialogDescription>
                     {pending?.type === 'folder'
                        ? 'The folder and everything inside it will be deleted. This cannot be undone.'
                        : 'This cannot be undone.'}
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                     onClick={() => {
                        if (pending) purge.mutate(pending);
                     }}
                  >
                     Delete forever
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
      </div>
   );
}
