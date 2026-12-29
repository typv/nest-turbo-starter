import TrashList from '@/components/common/documents/trash-list';
import Header from '@/components/layout/headers/project/header';
import MainLayout from '@/components/layout/main-layout';

interface ProjectDocumentsTrashPageProps {
   params: Promise<{ orgId: string; projectId: string }>;
}

export default async function ProjectDocumentsTrashPage({
   params,
}: ProjectDocumentsTrashPageProps) {
   const { orgId, projectId } = await params;

   return (
      <MainLayout header={<Header projectId={projectId} />}>
         <TrashList drive={{ workspaceId: orgId, projectId }} />
      </MainLayout>
   );
}
