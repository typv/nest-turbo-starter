'use client';

import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Switch } from '@/components/ui/switch';
import { useUpdateMonitor } from '@/hooks/queries/use-monitors-query';
import { useFormatters } from '@/i18n/use-formatters';
import { formatOutage, formatUptime, monitorErrorText } from '@/lib/monitor-status';
import { type Monitor, type MonitorIncident, UPTIME_WINDOWS } from '@/services/monitors.service';
import { BellRing, ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'use-intl';
import { MonitorStatusLabel } from './monitor-status-label';

interface MonitorItemProps {
   projectId: string;
   monitor: Monitor;
   canManage: boolean;
   onDetails: () => void;
   onAlerts: () => void;
   onEdit: () => void;
   onDelete: () => void;
}

/** One server: its state, uptime and latest outages. */
export function MonitorItem({
   projectId,
   monitor,
   canManage,
   onDetails,
   onAlerts,
   onEdit,
   onDelete,
}: MonitorItemProps) {
   const t = useTranslations('uptime');
   const { formatDateTime, formatDistance } = useFormatters();
   const outage = monitor.incidents.find((incident) => incident.endedAt === null);

   return (
      <li className="relative px-4 py-3 text-sm transition-colors hover:bg-accent/40">
         <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0 flex-1 basis-56">
               <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="min-w-0 font-medium">
                     {/* Covers the whole card; the other controls lie above it. */}
                     <Button
                        type="button"
                        variant="link"
                        className="h-auto cursor-pointer justify-start p-0 text-left break-words whitespace-normal text-foreground after:absolute after:inset-0"
                        onClick={onDetails}
                     >
                        {monitor.name}
                     </Button>
                  </h3>
                  <MonitorStatusLabel monitor={monitor} />
               </div>
               <p className="mt-0.5 break-all text-xs text-muted-foreground">
                  {monitor.host}
                  {monitor.enabled && monitor.lastCheckedAt && (
                     <>
                        {' · '}
                        {t('checked', { ago: formatDistance(new Date(monitor.lastCheckedAt)) })}
                     </>
                  )}
                  {monitor.hasOwnAlerts && (
                     <>
                        {' · '}
                        {t('hasOwnAlerts')}
                     </>
                  )}
               </p>
               {monitor.enabled && outage && (
                  <p className="mt-0.5 text-xs text-destructive-foreground">
                     {t('downSince', { time: formatDateTime(new Date(outage.startedAt)) })}
                     {' · '}
                     {monitorErrorText(monitor.lastErrorCode ?? outage.errorCode, t)}
                  </p>
               )}
            </div>
            <UptimeFigures uptime={monitor.uptime} />
            <div className="relative z-10 flex shrink-0 items-center gap-1">
               <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 text-muted-foreground"
                  onClick={onAlerts}
                  aria-label={t('alertsOf', { name: monitor.name })}
               >
                  <BellRing className="size-4" />
               </Button>
               {canManage && (
                  <MonitorActions
                     projectId={projectId}
                     monitor={monitor}
                     onEdit={onEdit}
                     onDelete={onDelete}
                  />
               )}
            </div>
         </div>
         {monitor.incidents.length > 0 && <Outages incidents={monitor.incidents} />}
      </li>
   );
}

function UptimeFigures({ uptime }: { uptime: Monitor['uptime'] }) {
   const t = useTranslations('uptime');
   const locale = useLocale();
   return (
      <dl className="grid w-60 shrink-0 grid-cols-3 gap-4">
         {UPTIME_WINDOWS.map((window) => {
            const percent = uptime[window];
            return (
               <div key={window}>
                  <dt className="text-xs text-muted-foreground">{t(window)}</dt>
                  <dd className={percent === null ? 'text-xs' : 'font-medium tabular-nums'}>
                     {percent === null ? t('noData') : formatUptime(percent, locale)}
                  </dd>
               </div>
            );
         })}
      </dl>
   );
}

function MonitorActions({
   projectId,
   monitor: { id, name, enabled },
   onEdit,
   onDelete,
}: Omit<MonitorItemProps, 'canManage' | 'onDetails' | 'onAlerts'>) {
   const t = useTranslations('uptime');
   const update = useUpdateMonitor(projectId);
   return (
      <>
         <Switch
            className="mx-2"
            checked={enabled}
            disabled={update.isPending}
            onCheckedChange={(checked) => update.mutate({ id, enabled: checked })}
            aria-label={t('monitorName', { name })}
         />
         <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground"
            onClick={onEdit}
            aria-label={t('editName', { name })}
         >
            <Pencil className="size-4" />
         </Button>
         <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground"
            onClick={onDelete}
            aria-label={t('deleteName', { name })}
         >
            <Trash2 className="size-4" />
         </Button>
      </>
   );
}

function Outages({ incidents }: { incidents: MonitorIncident[] }) {
   const t = useTranslations('uptime');
   const { formatDateTime } = useFormatters();
   return (
      <Collapsible className="relative z-10 mt-2 w-fit">
         <CollapsibleTrigger asChild>
            <Button
               type="button"
               variant="ghost"
               size="sm"
               className="group -ml-2 h-7 px-2 text-xs text-muted-foreground"
            >
               {t('recentOutages', { count: incidents.length })}
               <ChevronDown className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
            </Button>
         </CollapsibleTrigger>
         <CollapsibleContent>
            <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
               {incidents.map(({ id, startedAt, endedAt, errorCode }) => (
                  <li key={id}>
                     {formatDateTime(new Date(startedAt))}
                     {' · '}
                     {endedAt
                        ? formatOutage(new Date(startedAt), new Date(endedAt), t)
                        : t('stillDown')}
                     {' · '}
                     {monitorErrorText(errorCode, t)}
                  </li>
               ))}
            </ul>
         </CollapsibleContent>
      </Collapsible>
   );
}
