import type { MessageKey } from '@/i18n/types';
import { displayStatus, type MonitorDisplayStatus } from '@/lib/monitor-status';
import { cn } from '@/lib/utils';
import type { Monitor } from '@/services/monitors.service';
import { useTranslations } from 'use-intl';

const LABELS: Record<MonitorDisplayStatus, MessageKey<'uptime'>> = {
   up: 'statusUp',
   down: 'statusDown',
   pending: 'statusPending',
   paused: 'statusPaused',
};
const DOTS: Record<MonitorDisplayStatus, string> = {
   up: 'bg-emerald-500',
   down: 'bg-destructive-foreground',
   pending: 'bg-amber-500',
   paused: 'bg-muted-foreground/50',
};

export function MonitorStatusLabel({ monitor }: { monitor: Pick<Monitor, 'enabled' | 'status'> }) {
   const t = useTranslations('uptime');
   const status = displayStatus(monitor);
   return (
      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
         <span className={cn('size-2 rounded-full', DOTS[status])} aria-hidden="true" />
         {t(LABELS[status])}
      </span>
   );
}
