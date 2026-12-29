import { Suspense } from 'react';
import DocumentsBrowser from '@/components/common/documents/documents-browser';
import DocumentsHeader from '@/components/common/documents/documents-header';
import MainLayout from '@/components/layout/main-layout';

interface DocumentsPageProps {
   params: Promise<{ orgId: string }>;
}

export default async function DocumentsPage({ params }: DocumentsPageProps) {
   const { orgId } = await params;

   return (
      <MainLayout header={<DocumentsHeader />} headersNumber={1}>
         <Suspense>
            <DocumentsBrowser key={orgId} drive={{ workspaceId: orgId }} />
         </Suspense>
      </MainLayout>
   );
}
