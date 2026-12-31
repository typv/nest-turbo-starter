'use client';

import { ProjectCombobox } from '@/components/common/costs/project-combobox';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { useMonitors } from '@/hooks/queries/use-monitors-query';
import { displayStatus, MAX_MONITORS } from '@/lib/monitor-status';
import { ApiError } from '@/services/api-client';
import type { Monitor, ProjectMonitors } from '@/services/monitors.service';
import { Activity, BellRing, Lock, Plus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { parseAsString, useQueryState } from 'nuqs';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { DeleteMonitorDialog } from './delete-monitor-dialog';
import { MissingGroupHint } from './missing-group-hint';
import { MonitorAlertsDialog } from './monitor-alerts-dialog';
import { MonitorDetailsSheet } from './monitor-details-sheet';
import { MonitorFormDialog } from './monitor-form-dialog';
import { MonitorItem } from './monitor-item';

const ALL = 'all';

type OpenDialog =
   | { kind: 'add' }
   | { kind: 'alerts'; project: ProjectMonitors; monitor?: Monitor }
   | { kind: 'details'; project: ProjectMonitors; monitor: Monitor }
   | { kind: 'edit' | 'delete'; projectId: string; monitor: Monitor };

function Notice({
   icon: Icon,
   title,
   children,
}: {
   icon: typeof Activity;
   title: string;
   children?: React.ReactNode;
}) {
   return (
      <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
         <Icon className="size-8 text-muted-foreground" aria-hidden />
         <p className="text-sm font-medium">{title}</p>
         {children}
      </div>
   );
}

function UptimeSkeleton() {
   const t = useTranslations('uptime');
   return (
      <div className="space-y-4 p-4 sm:p-6" role="status" aria-label={t('loading')}>
         <Skeleton className="h-8 w-full max-w-md" />
         <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
         </div>
         <Skeleton className="h-60" />
      </div>
   );
}

function Summary({ monitors }: { monitors: Monitor[] }) {
   const t = useTranslations('uptime');
   const count = (status: string) =>
      monitors.filter((monitor) => displayStatus(monitor) === status).length;
   const stats = [
      { label: t('total'), value: monitors.length },
      { label: t('running'), value: count('up') },
      { label: t('down'), value: count('down'), isAlert: count('down') > 0 },
   ];
   return (
      <dl className="grid grid-cols-3 gap-3">
         {stats.map(({ label, value, isAlert }) => (
            <div
               key={label}
               className="flex min-w-0 flex-col justify-between rounded-lg border p-4"
            >
               <dt className="text-xs text-muted-foreground">{label}</dt>
               <dd
                  className={
                     isAlert
                        ? 'mt-1 text-xl font-semibold text-destructive-foreground'
                        : 'mt-1 text-xl font-semibold'
                  }
               >
                  {value}
               </dd>
            </div>
         ))}
      </dl>
   );
}

/** Alert settings of a project; its name tells several buttons on a page apart. */
function AlertsButton({ projectName, onClick }: { projectName?: string; onClick: () => void }) {
   const t = useTranslations('uptime');
   return (
      <Button
         size="sm"
         variant="outline"
         className="h-8 shrink-0"
         aria-label={projectName && t('alertsOf', { name: projectName })}
         onClick={onClick}
      >
         <BellRing className="size-4" />
         {t('projectAlerts')}
      </Button>
   );
}

/** Servers of the workspace by project, or of one project. */
export default function UptimeView({ projectId }: { projectId?: string }) {
   const t = useTranslations('uptime');
   const { orgId } = useParams<{ orgId: string }>();
   const { data, error, refetch } = useMonitors(orgId, projectId);
   const [filter, setFilter] = useQueryState('project', parseAsString);
   const [dialog, setDialog] = useState<OpenDialog | null>(null);
   const close = () => setDialog(null);

   if (error instanceof ApiError && error.status === 403) {
      return <Notice icon={Lock} title={t('noAccess')} />;
   }
   if (!data) {
      if (!error) return <UptimeSkeleton />;
      return (
         <QueryErrorState subject={t('subject')} error={error} onRetry={() => void refetch()} />
      );
   }

   const monitored = data.filter((project) => project.items.length > 0);
   // The project in the URL may have no servers any more.
   const active = projectId ? undefined : monitored.find((project) => project.id === filter);
   const shown = active ? [active] : monitored;
   const manageable = data.filter((project) => project.canManage);
   const open = manageable.filter((project) => project.items.length < MAX_MONITORS);

   return (
      <div className="space-y-4 p-4 sm:p-6">
         {(monitored.length > 0 || manageable.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
               {!projectId && monitored.length > 0 && (
                  <ProjectCombobox
                     label={t('filterByProject')}
                     value={active?.id ?? ALL}
                     options={[
                        { value: ALL, label: t('allProjects') },
                        ...monitored.map(({ id, name }) => ({ value: id, label: name })),
                     ]}
                     className="h-8 max-w-52 gap-2 px-3 text-xs"
                     onChange={(value) => void setFilter(value === ALL ? null : value)}
                  />
               )}
               {projectId && (
                  <p className="text-xs text-muted-foreground">{t('serversDescription')}</p>
               )}
               <div className="ml-auto flex items-center gap-2">
                  {projectId && monitored.length > 0 && (
                     <AlertsButton
                        onClick={() => setDialog({ kind: 'alerts', project: monitored[0] })}
                     />
                  )}
                  {manageable.length > 0 && (
                     <Button
                        size="sm"
                        className="h-8"
                        disabled={open.length === 0}
                        onClick={() => setDialog({ kind: 'add' })}
                     >
                        <Plus className="size-4" />
                        {t('addServer')}
                     </Button>
                  )}
               </div>
            </div>
         )}
         {projectId && monitored.length > 0 && <MissingGroupHint projectId={projectId} />}
         {manageable.length > 0 && open.length === 0 && (
            <p className="text-xs text-muted-foreground">
               {t('limitReached', { max: MAX_MONITORS })}
            </p>
         )}

         {monitored.length === 0 ? (
            <Notice icon={Activity} title={t('noServers')}>
               <p className="max-w-sm text-sm text-muted-foreground">
                  {manageable.length > 0 ? t('noServersHint') : t('noServersMemberHint')}
               </p>
            </Notice>
         ) : (
            <>
               <Summary monitors={shown.flatMap((project) => project.items)} />
               {shown.map((project) => (
                  <section
                     key={project.id}
                     aria-label={projectId ? t('uptime') : project.name}
                     className="overflow-hidden rounded-lg border"
                  >
                     {!projectId && (
                        <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
                           <h2 className="min-w-0 text-sm font-medium break-words">
                              <Link
                                 href={ROUTES.WORKSPACE.PROJECT_UPTIME(orgId, project.id)}
                                 className="rounded-xs underline-offset-4 outline-none hover:underline focus-visible:underline"
                              >
                                 {project.name}
                              </Link>
                           </h2>
                           <AlertsButton
                              projectName={project.name}
                              onClick={() => setDialog({ kind: 'alerts', project })}
                           />
                        </div>
                     )}
                     <ul className="divide-y divide-border/60">
                        {project.items.map((monitor) => (
                           <MonitorItem
                              key={monitor.id}
                              projectId={project.id}
                              monitor={monitor}
                              canManage={project.canManage}
                              onDetails={() => setDialog({ kind: 'details', project, monitor })}
                              onAlerts={() => setDialog({ kind: 'alerts', project, monitor })}
                              onEdit={() =>
                                 setDialog({ kind: 'edit', projectId: project.id, monitor })
                              }
                              onDelete={() =>
                                 setDialog({ kind: 'delete', projectId: project.id, monitor })
                              }
                           />
                        ))}
                     </ul>
                  </section>
               ))}
            </>
         )}

         {dialog?.kind === 'add' && (
            <MonitorFormDialog
               projectId={projectId ?? open.find((project) => project.id === active?.id)?.id}
               projects={projectId ? undefined : open}
               onClose={close}
            />
         )}
         {dialog?.kind === 'details' && (
            <MonitorDetailsSheet
               projectId={dialog.project.id}
               canManage={dialog.project.canManage}
               // Its state may change while the details are open.
               monitor={
                  data
                     .flatMap((project) => project.items)
                     .find(({ id }) => id === dialog.monitor.id) ?? dialog.monitor
               }
               onClose={close}
            />
         )}
         {dialog?.kind === 'alerts' && (
            <MonitorAlertsDialog
               projectId={dialog.project.id}
               projectName={dialog.project.name}
               monitor={dialog.monitor}
               onClose={close}
            />
         )}
         {dialog?.kind === 'edit' && (
            <MonitorFormDialog
               projectId={dialog.projectId}
               monitor={dialog.monitor}
               onClose={close}
            />
         )}
         {dialog?.kind === 'delete' && (
            <DeleteMonitorDialog
               projectId={dialog.projectId}
               monitor={dialog.monitor}
               onClose={close}
            />
         )}
      </div>
   );
}
