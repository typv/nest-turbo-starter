import { Suspense } from 'react';
import UptimeView from '@/components/common/uptime/uptime-view';
import Header from '@/components/layout/headers/project/header';
import MainLayout from '@/components/layout/main-layout';

interface ProjectUptimePageProps {
   params: Promise<{ projectId: string }>;
}

export default async function ProjectUptimePage({ params }: ProjectUptimePageProps) {
   const { projectId } = await params;

   return (
      <MainLayout header={<Header projectId={projectId} />}>
         <Suspense>
            <UptimeView key={projectId} projectId={projectId} />
         </Suspense>
      </MainLayout>
   );
}
