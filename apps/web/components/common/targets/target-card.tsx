'use client';

import { useState } from 'react';
import { parseISO } from 'date-fns';
import { Archive, ArchiveRestore, ChevronRight, MoreHorizontal, Pencil, Plus } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Progress } from '@/components/ui/progress';
import { useArchiveTarget } from '@/hooks/queries/use-targets-query';
import { useFormatters } from '@/i18n/use-formatters';
import { targetProgress } from '@/lib/target-progress';
import { cn } from '@/lib/utils';
import type { Target } from '@/services/targets.service';
import { TargetHistory } from './target-history';
import { TargetNotificationsButton } from './target-notifications-button';

interface TargetCardProps {
   target: Target;
   canManage: boolean;
   onEdit: () => void;
   onRecord: () => void;
}

function TargetMenu({ target, onEdit }: Pick<TargetCardProps, 'target' | 'onEdit'>) {
   const t = useTranslations('targets');
   const tCommon = useTranslations('common');
   const archive = useArchiveTarget();
   const isArchived = target.archivedAt !== null;

   // Non-modal: a modal menu that opens a dialog leaves the page unclickable.
   return (
      <DropdownMenu modal={false}>
         <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7 shrink-0">
               <MoreHorizontal className="size-4" />
               <span className="sr-only">{t('actionsFor', { name: target.label })}</span>
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end">
            {!isArchived && (
               <DropdownMenuItem onSelect={onEdit}>
                  <Pencil className="size-4" />
                  {tCommon('edit')}
               </DropdownMenuItem>
            )}
            <DropdownMenuItem
               disabled={archive.isPending}
               onSelect={() => archive.mutate({ id: target.id, archived: !isArchived })}
            >
               {isArchived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
               {isArchived ? t('restore') : t('archive')}
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}

export function TargetCard({ target, canManage, onEdit, onRecord }: TargetCardProps) {
   const t = useTranslations('targets');
   const format = useFormatter();
   const { formatDate } = useFormatters();
   const [isHistoryOpen, setIsHistoryOpen] = useState(false);
   const { percent, isReached, remaining, exceeded } = targetProgress(target);
   const percentText = `${format.number(percent)}%`;
   const withUnit = (value: number) => `${format.number(value)} ${target.unit}`;

   return (
      <li className="space-y-3 rounded-lg border bg-container p-4">
         <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 space-y-1">
               <h2 className="text-sm font-medium break-words">{target.label}</h2>
               <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {isReached && <Badge variant="secondary">{t('reached')}</Badge>}
                  {target.overdue && <Badge variant="destructive">{t('overdue')}</Badge>}
                  {target.dueDate && (
                     <span>
                        {t('due', { date: formatDate(parseISO(target.dueDate), 'MMM d, yyyy') })}
                     </span>
                  )}
               </div>
            </div>
            {canManage && <TargetMenu target={target} onEdit={onEdit} />}
         </div>

         <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm tabular-nums">
               <span className="min-w-0 break-words">
                  <span className="font-medium">{format.number(target.achieved)}</span>
                  <span className="text-muted-foreground"> / {withUnit(target.targetValue)}</span>
               </span>
               <span className="font-medium">{percentText}</span>
            </div>
            <Progress
               value={Math.min(100, percent)}
               aria-label={t('progressOf', { name: target.label })}
               aria-valuenow={Math.min(100, percent)}
               aria-valuetext={percentText}
            />
            {remaining + exceeded > 0 && (
               <p className="text-xs break-words text-muted-foreground tabular-nums">
                  {remaining > 0
                     ? t('remaining', { amount: withUnit(remaining) })
                     : t('exceeded', { amount: withUnit(exceeded) })}
               </p>
            )}
         </div>

         {canManage && !target.archivedAt && <TargetNotificationsButton target={target} />}

         <Collapsible open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
            <div className="flex items-center justify-between gap-2">
               <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="xs" className="-ml-2 text-muted-foreground">
                     <ChevronRight
                        className={cn('size-4 transition-transform', isHistoryOpen && 'rotate-90')}
                     />
                     {t('history', { count: target.entryCount })}
                  </Button>
               </CollapsibleTrigger>
               {canManage && !target.archivedAt && (
                  <Button size="xs" variant="outline" onClick={onRecord}>
                     <Plus className="size-4" />
                     {t('record')}
                  </Button>
               )}
            </div>
            <CollapsibleContent className="pt-2">
               <TargetHistory target={target} canManage={canManage && !target.archivedAt} />
            </CollapsibleContent>
         </Collapsible>
      </li>
   );
}
