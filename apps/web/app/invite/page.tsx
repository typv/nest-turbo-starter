'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, LoaderCircle } from 'lucide-react';

import { ROUTES } from '@/constants/routes';
import { useJoinWorkspace } from '@/hooks/queries';
import { saveActiveWorkspace } from '@/lib/utils/workspace-persistence';
import { buildInvitationAuthUrl, readWorkspaceInvitation } from '@/lib/workspace-invitation';
import { useAuthStore } from '@/store/auth-store';
import { useTranslations } from 'use-intl';
import { LanguageSelect } from '@/components/layout/language-select';

function InviteEntry() {
   const t = useTranslations('auth');

   const router = useRouter();
   const searchParams = useSearchParams();
   const invitation = React.useMemo(() => readWorkspaceInvitation(searchParams), [searchParams]);
   const email = searchParams.get('email') || undefined;
   const { isAuthenticated, isSessionInitialized } = useAuthStore();
   const joinWorkspaceMutation = useJoinWorkspace();
   const hasStarted = React.useRef(false);
   const [error, setError] = React.useState<string | null>(null);

   React.useEffect(() => {
      if (!invitation || !isSessionInitialized || hasStarted.current) return;

      hasStarted.current = true;
      if (!isAuthenticated) {
         router.replace(buildInvitationAuthUrl(ROUTES.AUTH.SIGNUP, invitation, email));
         return;
      }

      void joinWorkspaceMutation
         .mutateAsync(invitation)
         .then((workspace) => {
            saveActiveWorkspace(workspace.slug);
            router.replace(ROUTES.WORKSPACE.MY_ISSUES(workspace.slug));
         })
         .catch((joinError: unknown) => {
            setError(
               joinError instanceof Error ? joinError.message : t('couldNotAcceptThisInvitation')
            );
         });
   }, [email, isAuthenticated, isSessionInitialized, joinWorkspaceMutation, router, invitation, t]);

   const message = !invitation
      ? t('thisInvitationLinkIsInvalid')
      : error
        ? error
        : isSessionInitialized
          ? t('acceptingYourWorkspaceInvitation')
          : t('checkingYourSession');

   return (
      <main className="relative min-h-screen flex items-center justify-center bg-background px-4">
         <LanguageSelect className="absolute top-4 right-4" />
         <div className="w-full max-w-sm rounded-2xl border border-border/60 bg-card/60 p-7 text-center shadow-2xl shadow-black/40">
            {error || !invitation ? (
               <AlertCircle className="mx-auto mb-3 size-6 text-destructive" />
            ) : (
               <LoaderCircle className="mx-auto mb-3 size-6 animate-spin text-primary" />
            )}
            <h1 className="text-lg font-semibold">{t('workspaceInvitation')}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{message}</p>
         </div>
      </main>
   );
}

export default function InvitePage() {
   return (
      <React.Suspense fallback={<div className="min-h-screen bg-background" />}>
         <InviteEntry />
      </React.Suspense>
   );
}
