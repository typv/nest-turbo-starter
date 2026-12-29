import { Suspense } from 'react';
import CostsView from '@/components/common/costs/costs-view';
import Header from '@/components/layout/headers/project/header';
import MainLayout from '@/components/layout/main-layout';

interface ProjectCostsPageProps {
   params: Promise<{ projectId: string }>;
}

export default async function ProjectCostsPage({ params }: ProjectCostsPageProps) {
   const { projectId } = await params;

   return (
      <MainLayout header={<Header projectId={projectId} />}>
         <Suspense>
            <CostsView key={projectId} projectId={projectId} />
         </Suspense>
      </MainLayout>
   );
}
