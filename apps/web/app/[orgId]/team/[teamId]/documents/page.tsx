import { redirect } from 'next/navigation';
import { ROUTES } from '@/constants/routes';

/** Documents are shared by the whole workspace; old team links land there. */
export default async function TeamDocumentsPage({
   params,
}: {
   params: Promise<{ orgId: string }>;
}) {
   const { orgId } = await params;
   redirect(ROUTES.WORKSPACE.DOCUMENTS(orgId));
}
