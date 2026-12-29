'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTargetEntries } from '@/hooks/queries/use-targets-query';
import { useFormatters } from '@/i18n/use-formatters';
import type { Target, TargetEntry } from '@/services/targets.service';
import { DeleteTargetEntryDialog } from './delete-target-entry-dialog';

interface TargetHistoryProps {
   target: Target;
   canManage: boolean;
}

/** The latest results of a target, newest first. */
export function TargetHistory({ target, canManage }: TargetHistoryProps) {
   const t = useTranslations('targets');
   const tCommon = useTranslations('common');
   const format = useFormatter();
   const { formatDateTime } = useFormatters();
   const { data, error, isPending, refetch } = useTargetEntries(target.id);
   const [deleting, setDeleting] = useState<TargetEntry | null>(null);
   const amountText = (entry: TargetEntry) => `+${format.number(entry.amount)} ${target.unit}`;

   if (isPending) {
      return <Skeleton className="h-12" role="status" aria-label={t('loadingHistory')} />;
   }
   if (!data) {
      return (
         <QueryErrorState
            compact
            subject={t('historySubject')}
            error={error}
            onRetry={() => void refetch()}
         />
      );
   }
   if (data.items.length === 0) {
      return <p className="py-2 text-sm text-muted-foreground">{t('noEntries')}</p>;
   }

   return (
      <>
         <ul className="divide-y rounded-lg border">
            {data.items.map((entry) => (
               <li key={entry.id} className="flex items-start gap-2 px-3 py-2">
                  <div className="min-w-0 flex-1 text-sm">
                     <p className="font-medium break-words tabular-nums">{amountText(entry)}</p>
                     <p className="break-words">{entry.reason}</p>
                     <p className="text-xs break-words text-muted-foreground">
                        {entry.actorName ?? tCommon('unknownMember')} ·{' '}
                        <time dateTime={entry.occurredAt}>
                           {formatDateTime(new Date(entry.occurredAt))}
                        </time>
                     </p>
                  </div>
                  {canManage && (
                     <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 shrink-0 text-muted-foreground"
                        aria-label={t('deleteEntry', { amount: amountText(entry) })}
                        onClick={() => setDeleting(entry)}
                     >
                        <Trash2 className="size-4" />
                     </Button>
                  )}
               </li>
            ))}
         </ul>
         {target.entryCount > data.items.length && (
            <p className="pt-2 text-xs text-muted-foreground">
               {t('latestEntries', { shown: data.items.length, count: target.entryCount })}
            </p>
         )}
         {deleting && (
            <DeleteTargetEntryDialog
               targetId={target.id}
               entryId={deleting.id}
               amount={amountText(deleting)}
               onClose={() => setDeleting(null)}
            />
         )}
      </>
   );
}
