'use client';

import QueryErrorState from '@/components/common/query-error-state';
import {
   Sheet,
   SheetContent,
   SheetDescription,
   SheetHeader,
   SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMonitorHours } from '@/hooks/queries/use-monitors-query';
import { useReturnFocus } from '@/hooks/use-return-focus';
import { formatUptime } from '@/lib/monitor-status';
import { type Monitor, UPTIME_WINDOWS, type UptimeWindow } from '@/services/monitors.service';
import { useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { MonitorFailures, UndetailedFailures } from './monitor-failures';
import { MonitorStatusLabel } from './monitor-status-label';
import { UptimeStrip } from './uptime-strip';

interface MonitorDetailsSheetProps {
   projectId: string;
   monitor: Monitor;
   canManage: boolean;
   onClose: () => void;
}

/** What the uptime of one server is made of: when calls failed, and why. */
export function MonitorDetailsSheet({
   projectId,
   monitor,
   canManage,
   onClose,
}: MonitorDetailsSheetProps) {
   const t = useTranslations('uptime');
   const returnFocus = useReturnFocus();
   const [window, setWindow] = useState<UptimeWindow>('day');

   return (
      <Sheet open onOpenChange={(open) => !open && onClose()}>
         <SheetContent
            className="w-full gap-0 overflow-y-auto sm:max-w-xl"
            onCloseAutoFocus={returnFocus}
         >
            <SheetHeader className="pr-12">
               <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <SheetTitle className="min-w-0 break-words">{monitor.name}</SheetTitle>
                  <MonitorStatusLabel monitor={monitor} />
               </div>
               <SheetDescription className="break-all">
                  {monitor.host} · {t('calledEveryMinute')}
               </SheetDescription>
            </SheetHeader>
            <Tabs
               value={window}
               onValueChange={(value) => setWindow(value as UptimeWindow)}
               className="gap-4 px-4 pb-6"
            >
               <TabsList>
                  {UPTIME_WINDOWS.map((value) => (
                     <TabsTrigger key={value} value={value}>
                        {t(value)}
                     </TabsTrigger>
                  ))}
               </TabsList>
               <TabsContent value={window}>
                  <WindowDetails
                     projectId={projectId}
                     monitorId={monitor.id}
                     window={window}
                     canManage={canManage}
                  />
               </TabsContent>
            </Tabs>
         </SheetContent>
      </Sheet>
   );
}

function WindowDetails(props: {
   projectId: string;
   monitorId: string;
   window: UptimeWindow;
   canManage: boolean;
}) {
   const t = useTranslations('uptime');
   const locale = useLocale();
   const { data, error, refetch } = useMonitorHours(props.projectId, props.monitorId, props.window);

   if (!data) {
      return error ? (
         <QueryErrorState
            compact
            subject={t('subject')}
            error={error}
            onRetry={() => void refetch()}
         />
      ) : (
         <Skeleton className="h-40" role="status" aria-label={t('loadingDetails')} />
      );
   }
   if (data.uptime === null) {
      return <p className="py-10 text-center text-sm text-muted-foreground">{t('noData')}</p>;
   }
   return (
      <div className="space-y-6">
         <div className="space-y-3">
            <p className="flex flex-wrap items-baseline gap-x-3">
               <span className="text-2xl font-semibold">{formatUptime(data.uptime, locale)}</span>
               <span className="text-sm text-muted-foreground">
                  {t('failuresOfChecks', { failures: data.failures, checks: data.checks })}
               </span>
            </p>
            <UptimeStrip hours={data.hours} window={props.window} />
         </div>
         {data.failures === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noFailures')}</p>
         ) : (
            <>
               {/* Another window starts from its first page. */}
               <MonitorFailures key={props.window} {...props} />
               <UndetailedFailures hours={data.hours} />
            </>
         )}
      </div>
   );
}
