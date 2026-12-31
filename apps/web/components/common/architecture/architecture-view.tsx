'use client';

import { useParams } from 'next/navigation';
import { Network } from 'lucide-react';
import { useTranslations } from 'use-intl';
import PageEditor from '@/components/common/documents/page-editor';
import { PrivateDocumentsNotice } from '@/components/common/documents/private-documents-notice';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
   useArchitecturePage,
   useCreateArchitecturePage,
} from '@/hooks/queries/use-documents-query';
import { architectureTemplate } from '@/lib/architecture-template';
import { ApiError } from '@/services/api-client';

/** Project "Architecture" tab: one page, edited in place. */
export default function ArchitectureView({ projectId }: { projectId: string }) {
   const t = useTranslations('architecture');
   const tCatalog = useTranslations('catalog');
   const { orgId } = useParams<{ orgId: string }>();
   const { data, isLoading, error, refetch } = useArchitecturePage(projectId);
   const create = useCreateArchitecturePage(projectId);

   if (error instanceof ApiError && error.status === 403) {
      return <PrivateDocumentsNotice drive={{ workspaceId: orgId, projectId }} />;
   }
   if (error) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.architecture')}
            error={error}
            onRetry={() => refetch()}
         />
      );
   }
   if (isLoading || !data) {
      return (
         <div className="mx-auto w-full max-w-3xl space-y-4 px-6 py-8">
            <Skeleton className="h-9 w-72" />
            <Skeleton className="h-40 w-full" />
         </div>
      );
   }
   if (data.documentId) return <PageEditor documentId={data.documentId} />;

   return (
      <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
         <Network className="size-8 text-muted-foreground" aria-hidden />
         <p className="text-sm font-medium">{t('noPageYet')}</p>
         <p className="max-w-sm text-sm text-muted-foreground">{t('noPageYetHint')}</p>
         <Button
            size="sm"
            disabled={create.isPending}
            onClick={() => create.mutate({ name: t('pageName'), content: architectureTemplate(t) })}
         >
            {create.isPending ? t('creating') : t('createPage')}
         </Button>
      </div>
   );
}
