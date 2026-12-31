'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import type { Editor } from '@tiptap/react';
import { toast } from 'sonner';
import { PageExportMenu } from '@/components/common/architecture/page-export-menu';
import { documentBlocks } from '@/components/common/editor/diagrams/document-blocks';
import { LinearEditor } from '@/components/common/editor/linear-editor';
import QueryErrorState from '@/components/common/query-error-state';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { documentKeys } from '@/hooks/queries/keys';
import { useDrivePage, useUpdateDriveEntry } from '@/hooks/queries/use-documents-query';
import { createPageAutosave, SaveState } from '@/lib/page-autosave';
import { ApiError } from '@/services/api-client';
import { documentsService, DrivePage } from '@/services/documents.service';
import { DocumentsBreadcrumbs } from './documents-breadcrumbs';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

const STATE_LABEL: Record<SaveState, MessageKey<'workspace'>> = {
   saved: 'saved',
   dirty: 'unsavedChanges',
   saving: 'saving',
   error: 'couldNotSave',
   conflict: 'notSaved',
};

function PageContent({ page, onReload }: { page: DrivePage; onReload: () => void }) {
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const queryClient = useQueryClient();
   const update = useUpdateDriveEntry();
   const [blocks] = React.useState(() => documentBlocks(page.id));
   const [editor, setEditor] = React.useState<Editor | null>(null);
   const [title, setTitle] = React.useState(page.name);
   const [savedTitle, setSavedTitle] = React.useState(page.name);
   const [saveState, setSaveState] = React.useState<SaveState>('saved');
   const [saveError, setSaveError] = React.useState<string | null>(null);
   const [autosave] = React.useState(() =>
      createPageAutosave({
         content: page.content,
         version: page.contentVersion,
         save: (content, baseVersion) =>
            documentsService.saveContent(page.id, content, baseVersion),
         isConflict: (error) => error instanceof ApiError && error.status === 409,
         onState: (state, error) => {
            setSaveState(state);
            setSaveError(error instanceof Error ? error.message : null);
            if (state === 'saved') {
               queryClient.invalidateQueries({ queryKey: documentKeys.lists() });
            }
         },
      })
   );

   // Leaving the page cancels the editor's debounce timer, so save here.
   React.useEffect(() => {
      const warn = (event: BeforeUnloadEvent) => {
         if (autosave.hasUnsaved()) event.preventDefault();
      };
      window.addEventListener('beforeunload', warn);
      return () => {
         window.removeEventListener('beforeunload', warn);
         void autosave.flush();
      };
   }, [autosave]);

   const saveTitle = () => {
      const name = title.trim();
      if (!name || name === savedTitle) {
         setTitle(savedTitle);
         return;
      }
      update.mutate(
         { target: { type: 'document', entry: page }, changes: { name } },
         { onSuccess: () => setSavedTitle(name), onError: () => setTitle(savedTitle) }
      );
   };

   const copyMine = async () => {
      try {
         await navigator.clipboard.writeText(autosave.latestContent());
         toast.success(t('yourVersionWasCopied'));
      } catch {
         toast.error(t('couldNotCopyToThe'));
      }
   };

   return (
      <div className="w-full min-h-full">
         <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-2 border-b border-border/50">
            <DocumentsBreadcrumbs
               drive={{ workspaceId: orgId, projectId: page.projectId ?? undefined }}
               crumbs={page.breadcrumbs}
               current={savedTitle}
            />
            <div className="flex items-center gap-3">
               <span role="status" className="text-xs text-muted-foreground">
                  {t(STATE_LABEL[saveState])}
               </span>
               {page.purpose === 'architecture' && (
                  <PageExportMenu documentId={page.id} title={savedTitle} editor={editor} />
               )}
            </div>
         </div>
         <div className="mx-auto w-full max-w-3xl px-6 py-8 space-y-4">
            {saveState === 'conflict' && (
               <Alert variant="destructive">
                  <AlertTitle>{t('someoneElseChangedThisDocument')}</AlertTitle>
                  <AlertDescription className="space-y-2">
                     <p>{t('yourTextIsStillHere')}</p>
                     <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={copyMine}>
                           {t('copyMyVersion')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={onReload}>
                           {t('discardMineAndLoadLatest')}
                        </Button>
                     </div>
                  </AlertDescription>
               </Alert>
            )}
            {saveState === 'error' && (
               <Alert variant="destructive">
                  <AlertTitle>{t('changesAreNotSaved')}</AlertTitle>
                  <AlertDescription className="space-y-2">
                     <p>{saveError ?? t('theServerDidNotRespond')}</p>
                     <Button size="sm" variant="outline" onClick={() => void autosave.flush()}>
                        {tCommon('retry')}
                     </Button>
                  </AlertDescription>
               </Alert>
            )}
            <div className="flex items-center gap-3">
               <span aria-hidden className="text-3xl leading-none">
                  {page.icon}
               </span>
               <Input
                  aria-label={t('documentTitle')}
                  value={title}
                  maxLength={255}
                  onChange={(event) => setTitle(event.target.value)}
                  onBlur={saveTitle}
                  onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
                  className="h-auto border-none bg-transparent px-0 text-2xl md:text-2xl font-semibold shadow-none focus-visible:ring-0"
               />
            </div>
            <LinearEditor
               documentBlocks={blocks}
               onReady={setEditor}
               value={page.content}
               placeholder={t('writeSomethingOrTypeFor')}
               minHeight="min-h-[50vh]"
               onChange={autosave.change}
               onSave={() => void autosave.flush()}
            />
         </div>
      </div>
   );
}

/** Edits the page in the address, unless it is told which one. */
export default function PageEditor({ documentId: ownId }: { documentId?: string }) {
   const tCatalog = useTranslations('catalog');
   const params = useParams<{ documentId: string }>();
   const documentId = ownId ?? params.documentId;
   const { data: page, isFetching, isError, error, refetch } = useDrivePage(documentId);
   const [revision, setRevision] = React.useState(0);

   if (isError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.document')}
            error={error}
            onRetry={() => refetch()}
         />
      );
   }
   if (!page || isFetching) {
      return (
         <div className="mx-auto w-full max-w-3xl px-6 py-8 space-y-4">
            <Skeleton className="h-9 w-72" />
            <Skeleton className="h-40 w-full" />
         </div>
      );
   }

   // A new key discards the old editor and its autosave state.
   return (
      <PageContent
         key={`${page.id}:${revision}`}
         page={page}
         onReload={async () => {
            await refetch();
            setRevision((value) => value + 1);
         }}
      />
   );
}
