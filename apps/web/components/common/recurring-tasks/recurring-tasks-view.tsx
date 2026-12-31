'use client';

import { type ReactNode, useId, useState } from 'react';
import { CalendarCheck, Lock, type LucideIcon, Plus } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'use-intl';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useRecurringTasks } from '@/hooks/queries/use-recurring-tasks-query';
import { useIsWorkspaceGuest } from '@/hooks/queries/use-workspaces-query';
import { groupByFrequency } from '@/lib/recurring-tasks';
import { ApiError } from '@/services/api-client';
import type { RecurringTask } from '@/services/recurring-tasks.service';
import { DeleteRecurringTaskDialog } from './delete-recurring-task-dialog';
import { RecurringTaskFormDialog } from './recurring-task-form-dialog';
import { RecurringTaskRow } from './recurring-task-row';

type OpenDialog = { kind: 'create' } | { kind: 'edit' | 'delete'; task: RecurringTask };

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

function Group({ title, children }: { title: string; children: ReactNode }) {
   const headingId = useId();
   return (
      <section aria-labelledby={headingId} className="space-y-3">
         <h2 id={headingId} className="text-sm font-medium text-muted-foreground">
            {title}
         </h2>
         <ul className="space-y-3">{children}</ul>
      </section>
   );
}

/** Work that comes back every day, month or year; everyone can tick it off. */
export default function RecurringTasksView() {
   const t = useTranslations('recurringTasks');
   const { orgId } = useParams<{ orgId: string }>();
   const isGuest = useIsWorkspaceGuest();
   const [dialog, setDialog] = useState<OpenDialog | null>(null);
   const { data, error, isPending, refetch } = useRecurringTasks(orgId, !isGuest);
   const closeDialog = () => setDialog(null);

   if (isGuest || (error instanceof ApiError && error.status === 403)) {
      return <Notice icon={Lock} title={t('noAccess')} />;
   }

   const createButton = (
      <Button size="sm" onClick={() => setDialog({ kind: 'create' })}>
         <Plus className="size-4" />
         {t('newTask')}
      </Button>
   );

   const renderTasks = () => {
      if (isPending) {
         return (
            <div className="space-y-3" role="status" aria-label={t('loadingTasks')}>
               <Skeleton className="h-28" />
               <Skeleton className="h-28" />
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
      if (data.items.length === 0) {
         return (
            <Notice icon={CalendarCheck} title={t('noTasksYet')}>
               <p className="max-w-sm text-sm text-muted-foreground">
                  {data.canManage ? t('noTasksHint') : t('noTasksMemberHint')}
               </p>
               {data.canManage && createButton}
            </Notice>
         );
      }
      return (
         <div className="space-y-6">
            {data.canManage && <div className="flex justify-end">{createButton}</div>}
            {groupByFrequency(data.items).map(({ frequency, tasks }) => (
               <Group key={frequency} title={t(frequency)}>
                  {tasks.map((task) => (
                     <RecurringTaskRow
                        key={task.id}
                        task={task}
                        timezone={data.timezone}
                        canManage={data.canManage}
                        onEdit={() => setDialog({ kind: 'edit', task })}
                        onDelete={() => setDialog({ kind: 'delete', task })}
                     />
                  ))}
               </Group>
            ))}
         </div>
      );
   };

   return (
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
         {renderTasks()}
         {dialog?.kind === 'create' && (
            <RecurringTaskFormDialog workspaceId={orgId} onClose={closeDialog} />
         )}
         {dialog?.kind === 'edit' && (
            <RecurringTaskFormDialog workspaceId={orgId} task={dialog.task} onClose={closeDialog} />
         )}
         {dialog?.kind === 'delete' && (
            <DeleteRecurringTaskDialog task={dialog.task} onClose={closeDialog} />
         )}
      </div>
   );
}
