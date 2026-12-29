import { Suspense } from 'react';
import DocumentsBrowser from '@/components/common/documents/documents-browser';
import Header from '@/components/layout/headers/project/header';
import MainLayout from '@/components/layout/main-layout';

interface ProjectDocumentsPageProps {
   params: Promise<{ orgId: string; projectId: string }>;
}

export default async function ProjectDocumentsPage({ params }: ProjectDocumentsPageProps) {
   const { orgId, projectId } = await params;

   return (
      <MainLayout header={<Header projectId={projectId} />}>
         <Suspense>
            <DocumentsBrowser key={projectId} drive={{ workspaceId: orgId, projectId }} />
         </Suspense>
      </MainLayout>
   );
}
