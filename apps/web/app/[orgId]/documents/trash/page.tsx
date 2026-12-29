import DocumentsHeader from '@/components/common/documents/documents-header';
import TrashList from '@/components/common/documents/trash-list';
import MainLayout from '@/components/layout/main-layout';

interface DocumentsTrashPageProps {
   params: Promise<{ orgId: string }>;
}

export default async function DocumentsTrashPage({ params }: DocumentsTrashPageProps) {
   const { orgId } = await params;

   return (
      <MainLayout header={<DocumentsHeader />} headersNumber={1}>
         <TrashList drive={{ workspaceId: orgId }} />
      </MainLayout>
   );
}
