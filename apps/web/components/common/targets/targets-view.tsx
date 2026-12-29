'use client';

import { type ReactNode, useState } from 'react';
import { Archive, Lock, type LucideIcon, Plus, Target as TargetIcon } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'use-intl';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTargets } from '@/hooks/queries/use-targets-query';
import { useIsWorkspaceGuest } from '@/hooks/queries/use-workspaces-query';
import { ApiError } from '@/services/api-client';
import type { Target } from '@/services/targets.service';
import { TargetCard } from './target-card';
import { TargetEntryDialog } from './target-entry-dialog';
import { TargetFormDialog } from './target-form-dialog';

type OpenDialog = { kind: 'create' } | { kind: 'edit' | 'record'; target: Target };

interface NoticeProps {
   icon: LucideIcon;
   title: string;
   children?: ReactNode;
}

function Notice({ icon: Icon, title, children }: NoticeProps) {
   return (
      <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
         <Icon className="size-8 text-muted-foreground" aria-hidden />
         <p className="text-sm font-medium">{title}</p>
         {children}
      </div>
   );
}

/** Progress of the workspace's targets; owners and admins also manage them here. */
export default function TargetsView() {
   const t = useTranslations('targets');
   const { orgId } = useParams<{ orgId: string }>();
   const isGuest = useIsWorkspaceGuest();
   const [isArchive, setIsArchive] = useState(false);
   const [dialog, setDialog] = useState<OpenDialog | null>(null);
   const { data, error, isPending, refetch } = useTargets(orgId, isArchive, !isGuest);
   const closeDialog = () => setDialog(null);
   const openCreate = () => setDialog({ kind: 'create' });

   if (isGuest || (error instanceof ApiError && error.status === 403)) {
      return <Notice icon={Lock} title={t('noAccess')} />;
   }

   const renderEmpty = (canManage: boolean) => {
      if (isArchive) return <Notice icon={Archive} title={t('noArchivedTargets')} />;
      return (
         <Notice icon={TargetIcon} title={t('noTargetsYet')}>
            <p className="max-w-sm text-sm text-muted-foreground">
               {canManage ? t('noTargetsHint') : t('noTargetsMemberHint')}
            </p>
            {canManage && (
               <Button size="sm" onClick={openCreate}>
                  <Plus className="size-4" />
                  {t('newTarget')}
               </Button>
            )}
         </Notice>
      );
   };

   const renderTargets = () => {
      if (isPending) {
         return (
            <div className="space-y-3" role="status" aria-label={t('loadingTargets')}>
               <Skeleton className="h-36" />
               <Skeleton className="h-36" />
            </div>
         );
      }
      if (!data) {
         return (
            <QueryErrorState
               subject={t('listSubject')}
               error={error}
               onRetry={() => void refetch()}
            />
         );
      }
      if (data.items.length === 0) return renderEmpty(data.canManage);
      return (
         <ul className="space-y-3">
            {data.items.map((target) => (
               <TargetCard
                  key={target.id}
                  target={target}
                  canManage={data.canManage}
                  onEdit={() => setDialog({ kind: 'edit', target })}
                  onRecord={() => setDialog({ kind: 'record', target })}
               />
            ))}
         </ul>
      );
   };

   return (
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
         <Tabs
            value={isArchive ? 'archived' : 'running'}
            onValueChange={(value) => setIsArchive(value === 'archived')}
            className="gap-4"
         >
            <div className="flex flex-wrap items-center justify-between gap-2">
               <TabsList>
                  <TabsTrigger value="running">{t('running')}</TabsTrigger>
                  <TabsTrigger value="archived">{t('archived')}</TabsTrigger>
               </TabsList>
               {data?.canManage && !isArchive && data.items.length > 0 && (
                  <Button size="sm" onClick={openCreate}>
                     <Plus className="size-4" />
                     {t('newTarget')}
                  </Button>
               )}
            </div>
            <TabsContent value={isArchive ? 'archived' : 'running'}>{renderTargets()}</TabsContent>
         </Tabs>

         {dialog?.kind === 'create' && (
            <TargetFormDialog workspaceId={orgId} onClose={closeDialog} />
         )}
         {dialog?.kind === 'edit' && (
            <TargetFormDialog workspaceId={orgId} target={dialog.target} onClose={closeDialog} />
         )}
         {dialog?.kind === 'record' && (
            <TargetEntryDialog target={dialog.target} onClose={closeDialog} />
         )}
      </div>
   );
}
