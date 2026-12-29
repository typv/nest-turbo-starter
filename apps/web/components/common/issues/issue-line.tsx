'use client';

import type { Issue } from '@/mock-data/issues';
import { useCycles } from '@/hooks/queries/use-cycles-query';
import { useDisplaySettingsStore } from '@/store/display-settings-store';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AssigneeUser } from './assignee-user';
import { LabelBadge } from './label-badge';
import { PrioritySelector } from './priority-selector';
import { ProjectBadge } from './project-badge';
import { StatusSelector } from './status-selector';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu';
import { IssueContextMenu } from './issue-context-menu';
import { useTranslations } from 'use-intl';
import { useFormatters } from '@/i18n/use-formatters';

interface IssueLineProps {
   issue: Issue;
   layoutId?: boolean;
   isSelected?: boolean;
   isFocused?: boolean;
   selectionDisabled?: boolean;
   onToggleSelection?: (issueId: string, extendRange: boolean) => void;
   onFocusIssue?: (issueId: string) => void;
}

export function IssueLine({
   issue,
   layoutId = false,
   isSelected = false,
   isFocused = false,
   selectionDisabled = false,
   onToggleSelection,
   onFocusIssue,
}: IssueLineProps) {
   const { formatDate, formatTimeInStatus } = useFormatters();
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const { displayProperties } = useDisplaySettingsStore();
   const { data: cycles = [] } = useCycles(issue.teamId, { requireTeamId: true });
   const cycle =
      displayProperties.cycle && issue.cycleId
         ? cycles.find((c) => c.id === issue.cycleId)
         : undefined;

   return (
      <ContextMenu>
         <ContextMenuTrigger asChild>
            <motion.div
               {...(layoutId && { layoutId: `issue-line-${issue.identifier}` })}
               className={cn(
                  'group w-full flex items-center justify-start h-11 px-6 hover:bg-sidebar/50',
                  isSelected && 'bg-sidebar/70',
                  isFocused && 'ring-1 ring-inset ring-primary/25'
               )}
               data-issue-selection-id={issue.identifier}
               onMouseEnter={() => onFocusIssue?.(issue.identifier)}
               onFocusCapture={() => onFocusIssue?.(issue.identifier)}
            >
               {onToggleSelection && (
                  <button
                     type="button"
                     role="checkbox"
                     aria-checked={isSelected}
                     aria-label={t('selectIdentifier', { identifier: issue.identifier })}
                     disabled={selectionDisabled}
                     onMouseDown={(event) => event.stopPropagation()}
                     onClick={(event) => {
                        event.stopPropagation();
                        onToggleSelection(issue.identifier, event.shiftKey);
                     }}
                     className={cn(
                        'mr-2 flex size-4 shrink-0 items-center justify-center rounded border border-muted-foreground/40 text-primary opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 disabled:cursor-not-allowed',
                        (isSelected || selectionDisabled) && 'opacity-100',
                        isSelected && 'border-primary bg-primary/10'
                     )}
                  >
                     {isSelected && <Check className="size-3" aria-hidden="true" />}
                  </button>
               )}
               <div className="flex items-center gap-0.5">
                  {displayProperties.priority && (
                     <PrioritySelector priority={issue.priority} issueId={issue.id} />
                  )}
                  {displayProperties.id && (
                     <span className="text-sm hidden sm:inline-block text-muted-foreground font-normal w-[66px] truncate shrink-0 mr-0.5">
                        {issue.identifier}
                     </span>
                  )}
                  {displayProperties.status && (
                     <StatusSelector
                        status={issue.status}
                        issueId={issue.id}
                        teamId={issue.teamId}
                     />
                  )}
               </div>
               <Link
                  href={`/${orgId ?? ''}/issue/${issue.identifier}`}
                  className="min-w-0 flex items-center justify-start mr-1 ml-0.5"
               >
                  <span className="text-xs sm:text-sm font-medium truncate">{issue.title}</span>
               </Link>
               <div className="flex items-center justify-end gap-2 ml-auto sm:w-fit">
                  <div className="w-3 shrink-0"></div>
                  <div className="-space-x-5 hover:space-x-1 lg:space-x-1 items-center justify-end hidden sm:flex duration-200 transition-all">
                     {displayProperties.labels && <LabelBadge label={issue.labels} />}
                     {displayProperties.project && issue.project && (
                        <ProjectBadge project={issue.project} />
                     )}
                  </div>
                  {cycle && (
                     <span className="text-xs text-muted-foreground border border-border rounded-md px-1.5 py-0.5 shrink-0 hidden lg:inline-block">
                        {cycle.name}
                     </span>
                  )}
                  {displayProperties.dueDate && issue.dueDate && (
                     <span className="text-xs text-orange-400 shrink-0 hidden sm:inline-block">
                        {t('due', { value: formatDate(new Date(issue.dueDate), 'MMM dd') })}
                     </span>
                  )}
                  {displayProperties.timeInStatus && formatTimeInStatus(issue.statusChangedAt) && (
                     <span
                        className="text-xs text-muted-foreground shrink-0 hidden sm:inline-block"
                        title={t('inNameForStatusChanged', {
                           name: issue.status.name,
                           statusChangedAt: formatTimeInStatus(issue.statusChangedAt) ?? '',
                        })}
                     >
                        {formatTimeInStatus(issue.statusChangedAt)}
                     </span>
                  )}
                  {displayProperties.updated && issue.updatedAt && (
                     <span
                        className="text-xs text-muted-foreground shrink-0 hidden sm:inline-block"
                        title={tCommon('updated')}
                     >
                        {formatDate(new Date(issue.updatedAt), 'MMM dd')}
                     </span>
                  )}
                  {displayProperties.created && (
                     <span className="text-xs text-muted-foreground shrink-0 hidden sm:inline-block">
                        {formatDate(new Date(issue.createdAt), 'MMM dd')}
                     </span>
                  )}
                  {displayProperties.assignee && (
                     <AssigneeUser user={issue.assignee} issueIdentifier={issue.identifier} />
                  )}
               </div>
            </motion.div>
         </ContextMenuTrigger>
         <IssueContextMenu issue={issue} />
      </ContextMenu>
   );
}
