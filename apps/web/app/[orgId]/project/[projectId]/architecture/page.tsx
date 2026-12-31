import ArchitectureView from '@/components/common/architecture/architecture-view';
import Header from '@/components/layout/headers/project/header';
import MainLayout from '@/components/layout/main-layout';

interface ProjectArchitecturePageProps {
   params: Promise<{ projectId: string }>;
}

export default async function ProjectArchitecturePage({ params }: ProjectArchitecturePageProps) {
   const { projectId } = await params;

   return (
      <MainLayout header={<Header projectId={projectId} />}>
         <ArchitectureView key={projectId} projectId={projectId} />
      </MainLayout>
   );
}
