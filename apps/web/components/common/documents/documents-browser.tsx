'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import Link from 'next/link';
import { FilePlus, FolderPlus, Trash2 } from 'lucide-react';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
   useCreateDriveFolder,
   useCreateDrivePage,
   useDriveListing,
   useTrashDriveEntry,
   useUpdateDriveEntry,
} from '@/hooks/queries/use-documents-query';
import { sortDocuments } from '@/lib/documents-tree';
import { useDriveRoutes } from '@/hooks/use-drive-routes';
import type { Drive } from '@/lib/drive';
import { cn } from '@/lib/utils';
import { ApiError } from '@/services/api-client';
import type { DriveEntry, DriveItem } from '@/services/documents.service';
import { useDocumentsDisplayStore } from '@/store/documents-display-store';
import { DocumentsBreadcrumbs } from './documents-breadcrumbs';
import { DocumentsDisplayOptions } from './documents-display-options';
import { CARD_GRID, DocumentsCard, DocumentsGridSection, GalleryCard } from './documents-grid';
import type { EntryActions } from './documents-item-menu';
import { DocumentsProjects } from './documents-projects';
import { DocumentsRow, ROW_GRID } from './documents-row';
import { canPreview, downloadFile, FilePreviewDialog } from './file-preview-dialog';
import { SearchResults } from './document-search';
import { MoveDialog } from './move-dialog';
import { NameDialog } from './name-dialog';
import { PrivateDocumentsNotice } from './private-documents-notice';
import { UploadButton } from './upload-button';
import { UploadQueuePanel } from './upload-queue-panel';
import { useUploadQueue } from './use-upload-queue';
import { DropHandlers, useDropTarget } from './use-document-drag-drop';
import { useTranslations } from 'use-intl';

type OpenDialog =
   | { kind: 'new-folder' }
   | { kind: 'new-page' }
   | { kind: 'rename'; target: DriveEntry }
   | { kind: 'move'; target: DriveEntry }
   | { kind: 'preview'; file: DriveItem };

/** Dropping anywhere else in the listing targets the folder being shown. */
function CurrentFolderDropZone({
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
      <div
         ref={(node) => {
            target.drop(node);
         }}
         className={cn(
            'min-h-[60vh]',
            target.isOver && 'bg-primary/5 ring-1 ring-inset ring-primary'
         )}
      >
         {children}
      </div>
   );
}

/** Mount with a key per drive: open dialogs and uploads belong to one drive. */
export default function DocumentsBrowser({ drive }: { drive: Drive }) {
   return (
      <DndProvider backend={HTML5Backend}>
         <DocumentsListing drive={drive} />
      </DndProvider>
   );
}

function DocumentsListing({ drive }: { drive: Drive }) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const { routes } = useDriveRoutes(drive);
   const router = useRouter();
   const folderId = useSearchParams().get('folder') ?? undefined;
   const { data, isLoading, isError, error, refetch } = useDriveListing(drive, folderId);
   const { viewType, ordering, pinToTop } = useDocumentsDisplayStore();
   const createFolder = useCreateDriveFolder();
   const createPage = useCreateDrivePage();
   const update = useUpdateDriveEntry();
   const trash = useTrashDriveEntry();
   const [dialog, setDialog] = React.useState<OpenDialog | null>(null);
   const closeDialog = () => setDialog(null);
   const [searchText, setSearchText] = React.useState('');
   const [query, setQuery] = React.useState('');
   React.useEffect(() => {
      const timer = setTimeout(() => setQuery(searchText.trim()), 250);
      return () => clearTimeout(timer);
   }, [searchText]);
   const openFile = (file: DriveItem) =>
      canPreview(file) ? setDialog({ kind: 'preview', file }) : void downloadFile(file.id);
   const uploads = useUploadQueue(drive);
   const { mutate: updateEntry } = update;
   const { add: addUploads, addEntries } = uploads;
   const drop = React.useMemo<DropHandlers>(
      () => ({
         move: (target, destinationId) => updateEntry({ target, changes: { destinationId } }),
         upload: addUploads,
         uploadEntries: addEntries,
      }),
      [updateEntry, addUploads, addEntries]
   );

   const actions: EntryActions = {
      rename: (target) => setDialog({ kind: 'rename', target }),
      move: (target) => setDialog({ kind: 'move', target }),
      togglePin: (target) => {
         if (target.type !== 'document') return;
         update.mutate({ target, changes: { pinned: !target.entry.pinned } });
      },
      trash: (target) => trash.mutate(target),
   };

   if (error instanceof ApiError && error.status === 403) {
      return <PrivateDocumentsNotice drive={drive} />;
   }
   if (isError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.documents')}
            error={error}
            onRetry={() => refetch()}
         />
      );
   }

   const folders = sortDocuments(data?.folders ?? [], ordering, false);
   const items = sortDocuments(data?.items ?? [], ordering, pinToTop);
   const isList = viewType === 'list';
   const isGallery = viewType === 'gallery';
   const FolderEntry = isList ? DocumentsRow : DocumentsCard;
   const ItemEntry = isGallery ? GalleryCard : FolderEntry;
   const folderEntries = folders.map((folder) => (
      <FolderEntry
         key={folder.id}
         target={{ type: 'folder', entry: folder }}
         href={routes.folder(folder.id)}
         actions={actions}
         drop={drop}
      />
   ));
   const itemEntries = items.map((item) => (
      <ItemEntry
         key={item.id}
         target={{ type: 'document', entry: item }}
         href={item.kind === 'page' ? routes.document(item.id) : undefined}
         onOpen={() => openFile(item)}
         actions={actions}
         drop={drop}
      />
   ));
   const showsProjects = !drive.projectId && !folderId;
   const isEmpty = !isLoading && folders.length === 0 && items.length === 0;

   return (
      <div className="w-full min-h-full">
         <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-2 border-b border-border/50">
            <DocumentsBreadcrumbs drive={drive} crumbs={data?.breadcrumbs ?? []} drop={drop} />
            <div className="flex flex-wrap items-center gap-1">
               <Input
                  type="search"
                  aria-label={t('searchDocumentsByName')}
                  placeholder={t('searchByName')}
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  className="h-7 w-44 text-xs"
               />
               <Button size="xs" variant="ghost" onClick={() => setDialog({ kind: 'new-folder' })}>
                  <FolderPlus className="size-4" />
                  {t('newFolder')}
               </Button>
               <UploadButton
                  onFiles={(files) => uploads.add(files, folderId ?? null)}
                  onFolder={(files) => uploads.addPicked(files, folderId ?? null)}
               />
               <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => setDialog({ kind: 'new-page' })}
               >
                  <FilePlus className="size-4" />
                  {t('newDocument')}
               </Button>
               <DocumentsDisplayOptions />
               <Button asChild size="xs" variant="ghost">
                  <Link href={routes.trash}>
                     <Trash2 className="size-4" />
                     <span className="sr-only">{t('trash')}</span>
                  </Link>
               </Button>
            </div>
         </div>

         {query ? (
            <SearchResults
               drive={drive}
               query={query}
               onOpenFile={openFile}
               onNavigate={() => {
                  setSearchText('');
                  setQuery('');
               }}
            />
         ) : (
            <>
               {isList && (
                  <div
                     className={`${ROW_GRID} h-9 border-b border-border/50 text-xs text-muted-foreground`}
                  >
                     <span className="font-medium">{tCommon('name')}</span>
                     <span className="hidden md:block">{tCommon('created')}</span>
                     <span className="hidden md:block">{t('lastEdited')}</span>
                     <span className="hidden md:block" />
                     <span />
                  </div>
               )}

               {showsProjects && <DocumentsProjects workspaceId={drive.workspaceId} />}
               {showsProjects && isList && (
                  <h2 className="px-6 pt-4 pb-2 text-xs font-medium text-muted-foreground">
                     {t('sharedDocuments')}
                  </h2>
               )}

               <CurrentFolderDropZone folderId={folderId ?? null} drop={drop}>
                  {isLoading && !isList ? (
                     <div className={cn(CARD_GRID, 'px-6 py-4')}>
                        {[1, 2, 3].map((card) => (
                           <Skeleton key={card} className="h-28 w-full" />
                        ))}
                     </div>
                  ) : isLoading ? (
                     <div className="px-6 py-4 space-y-3">
                        {[1, 2, 3].map((row) => (
                           <Skeleton key={row} className="h-6 w-full" />
                        ))}
                     </div>
                  ) : isEmpty ? (
                     <p className="px-6 py-10 text-center text-sm text-muted-foreground">
                        {t('thisFolderIsEmptyDrop')}
                     </p>
                  ) : !isList ? (
                     <>
                        <DocumentsGridSection title={t('folders')}>
                           {folderEntries}
                        </DocumentsGridSection>
                        <DocumentsGridSection title={t('documents')} large={isGallery}>
                           {itemEntries}
                        </DocumentsGridSection>
                     </>
                  ) : (
                     <ul>
                        {folderEntries}
                        {itemEntries}
                     </ul>
                  )}
               </CurrentFolderDropZone>
            </>
         )}

         <UploadQueuePanel tasks={uploads.tasks} onRetry={uploads.retry} onClear={uploads.clear} />

         {dialog?.kind === 'preview' && (
            <FilePreviewDialog file={dialog.file} onClose={closeDialog} />
         )}
         {dialog?.kind === 'new-folder' && (
            <NameDialog
               title={t('newFolder')}
               submitLabel={t('createFolder')}
               initialIcon="📁"
               onClose={closeDialog}
               onSubmit={(values) =>
                  createFolder.mutateAsync({
                     ...values,
                     ...drive,
                     parentId: folderId ?? null,
                  })
               }
            />
         )}
         {dialog?.kind === 'new-page' && (
            <NameDialog
               title={t('newDocument')}
               submitLabel={t('createDocument')}
               initialIcon="📄"
               onClose={closeDialog}
               onSubmit={async (values) => {
                  const page = await createPage.mutateAsync({
                     ...values,
                     ...drive,
                     folderId: folderId ?? null,
                  });
                  router.push(routes.document(page.id));
               }}
            />
         )}
         {dialog?.kind === 'rename' && (
            <NameDialog
               title={t('rename')}
               submitLabel={tCommon('save')}
               initialName={dialog.target.entry.name}
               initialIcon={dialog.target.entry.icon}
               onClose={closeDialog}
               onSubmit={(changes) => update.mutateAsync({ target: dialog.target, changes })}
            />
         )}
         {dialog?.kind === 'move' && (
            <MoveDialog drive={drive} target={dialog.target} onClose={closeDialog} />
         )}
      </div>
   );
}
