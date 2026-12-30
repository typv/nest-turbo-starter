import DocumentsHeader from '@/components/common/documents/documents-header';
import TrashList from '@/components/common/documents/trash-list';
import MainLayout from '@/components/layout/main-layout';

interface DocumentsTrashPageProps {
   params: Promise<{ orgId: string }>;
   searchParams: Promise<{ project?: string | string[] }>;
}

export default async function DocumentsTrashPage({
   params,
   searchParams,
}: DocumentsTrashPageProps) {
   const { orgId } = await params;
   const { project } = await searchParams;
   const projectId = typeof project === 'string' && project ? project : undefined;

   return (
      <MainLayout header={<DocumentsHeader />} headersNumber={1}>
         <TrashList drive={{ workspaceId: orgId, projectId }} />
      </MainLayout>
   );
}
