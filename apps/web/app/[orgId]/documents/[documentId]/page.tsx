import DocumentsHeader from '@/components/common/documents/documents-header';
import PageEditor from '@/components/common/documents/page-editor';
import MainLayout from '@/components/layout/main-layout';

export default function DocumentPage() {
   return (
      <MainLayout header={<DocumentsHeader />} headersNumber={1}>
         <PageEditor />
      </MainLayout>
   );
}
