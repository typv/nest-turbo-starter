'use client';

import { useMonitorAlerts } from '@/hooks/queries/use-monitors-query';
import { AlertGroups } from './alert-groups';

/** Servers are checked, but nobody would hear of an outage. */
export function MissingGroupHint({ projectId }: { projectId: string }) {
   const { data } = useMonitorAlerts(projectId);
   if (!data?.canManage || data.groups.lark + data.groups.telegram > 0) return null;
   return <AlertGroups projectId={projectId} groups={data.groups} />;
}
