'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'use-intl';
import { ROUTES } from '@/constants/routes';
import type { MonitorAlerts } from '@/services/monitors.service';

/** Which chat groups are told when a server goes down, and where to change that. */
export function AlertGroups({
   projectId,
   groups,
}: {
   projectId: string;
   groups: MonitorAlerts['groups'];
}) {
   const t = useTranslations('uptime');
   const { orgId } = useParams<{ orgId: string }>();
   const hasGroup = groups.lark + groups.telegram > 0;

   return (
      <p className="text-xs text-muted-foreground">
         {hasGroup ? t('alertGroups', groups) : t('noAlertGroups')}{' '}
         <Link
            href={ROUTES.WORKSPACE.PROJECT_SETTINGS(orgId, projectId)}
            className="underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
         >
            {hasGroup ? t('manageGroups') : t('connectAGroup')}
         </Link>
      </p>
   );
}
