import DocumentsHeader from '@/components/common/documents/documents-header';
import TrashList from '@/components/common/documents/trash-list';
import MainLayout from '@/components/layout/main-layout';

export default function DocumentsTrashPage() {
   return (
      <MainLayout header={<DocumentsHeader />} headersNumber={1}>
         <TrashList />
      </MainLayout>
   );
}
