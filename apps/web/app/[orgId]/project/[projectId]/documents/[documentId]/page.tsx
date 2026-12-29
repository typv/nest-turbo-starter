import PageEditor from '@/components/common/documents/page-editor';
import Header from '@/components/layout/headers/project/header';
import MainLayout from '@/components/layout/main-layout';

interface ProjectDocumentPageProps {
   params: Promise<{ projectId: string }>;
}

export default async function ProjectDocumentPage({ params }: ProjectDocumentPageProps) {
   const { projectId } = await params;

   return (
      <MainLayout header={<Header projectId={projectId} />}>
         <PageEditor />
      </MainLayout>
   );
}
