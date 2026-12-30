import { Suspense } from 'react';
import DocumentsBrowser from '@/components/common/documents/documents-browser';
import DocumentsHeader from '@/components/common/documents/documents-header';
import MainLayout from '@/components/layout/main-layout';

interface DocumentsPageProps {
   params: Promise<{ orgId: string }>;
   /** `project` opens the documents of one project in place. */
   searchParams: Promise<{ project?: string | string[] }>;
}

export default async function DocumentsPage({ params, searchParams }: DocumentsPageProps) {
   const { orgId } = await params;
   const { project } = await searchParams;
   const projectId = typeof project === 'string' && project ? project : undefined;

   return (
      <MainLayout header={<DocumentsHeader />} headersNumber={1}>
         <Suspense>
            <DocumentsBrowser key={projectId ?? orgId} drive={{ workspaceId: orgId, projectId }} />
         </Suspense>
      </MainLayout>
   );
}
