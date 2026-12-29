import { Suspense } from 'react';
import DocumentsBrowser from '@/components/common/documents/documents-browser';
import DocumentsHeader from '@/components/common/documents/documents-header';
import MainLayout from '@/components/layout/main-layout';

export default function DocumentsPage() {
   return (
      <MainLayout header={<DocumentsHeader />} headersNumber={1}>
         <Suspense>
            <DocumentsBrowser />
         </Suspense>
      </MainLayout>
   );
}
