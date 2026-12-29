'use client';

import type { Issue } from '@/mock-data/issues';
import { useDisplaySettingsStore } from '@/store/display-settings-store';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { DragSourceMonitor, useDrag, useDragLayer } from 'react-dnd';
import { getEmptyImage } from 'react-dnd-html5-backend';
import { AssigneeUser } from './assignee-user';
import { LabelBadge } from './label-badge';
import { PrioritySelector } from './priority-selector';
import { ProjectBadge } from './project-badge';
import { StatusSelector } from './status-selector';
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu';
import { IssueContextMenu } from './issue-context-menu';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'use-intl';
import { useFormatters } from '@/i18n/use-formatters';

export const IssueDragType = 'ISSUE';
type IssueGridProps = {
   issue: Issue;
   isSelected?: boolean;
   isFocused?: boolean;
   selectionDisabled?: boolean;
   onToggleSelection?: (issueId: string, extendRange: boolean) => void;
   onFocusIssue?: (issueId: string) => void;
};

// Custom DragLayer component to render the drag preview
function IssueDragPreview({ issue }: { issue: Issue }) {
   const { formatDate } = useFormatters();
   return (
      <div className="w-full p-3 bg-background rounded-md border border-border/50 overflow-hidden">
         <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
               <PrioritySelector priority={issue.priority} issueId={issue.id} />
               <span className="text-xs text-muted-foreground font-medium">{issue.identifier}</span>
            </div>
            <StatusSelector status={issue.status} issueId={issue.id} teamId={issue.teamId} />
         </div>

         <h3 className="text-sm font-semibold mb-3 line-clamp-2">{issue.title}</h3>

         <div className="flex flex-wrap gap-1.5 mb-3 min-h-[1.5rem]">
            <LabelBadge label={issue.labels} />
            {issue.project && <ProjectBadge project={issue.project} />}
         </div>

         <div className="flex items-center justify-between mt-auto pt-2">
            <span className="text-xs text-muted-foreground">
               {formatDate(new Date(issue.createdAt), 'MMM dd')}
            </span>
            <AssigneeUser user={issue.assignee} issueIdentifier={issue.identifier} />
         </div>
      </div>
   );
}

// Custom DragLayer to show custom preview during drag
export function CustomDragLayer() {
   const { itemType, isDragging, item, currentOffset } = useDragLayer((monitor) => ({
      item: monitor.getItem() as Issue,
      itemType: monitor.getItemType(),
      currentOffset: monitor.getSourceClientOffset(),
      isDragging: monitor.isDragging(),
   }));

   if (!isDragging || itemType !== IssueDragType || !currentOffset) {
      return null;
   }

   return (
      <div
         className="fixed pointer-events-none z-50 left-0 top-0"
         style={{
            transform: `translate(${currentOffset.x}px, ${currentOffset.y}px)`,
            width: '348px', // Match the width of your cards
         }}
      >
         <IssueDragPreview issue={item} />
      </div>
   );
}

export function IssueGrid({
   issue,
   isSelected = false,
   isFocused = false,
   selectionDisabled = false,
   onToggleSelection,
   onFocusIssue,
}: IssueGridProps) {
   const { formatTimeInStatus, formatDate } = useFormatters();
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const ref = useRef<HTMLDivElement>(null);
   const { orgId } = useParams<{ orgId: string }>();
   const { displayProperties } = useDisplaySettingsStore();

   // Set up drag functionality.
   const [{ isDragging }, drag, preview] = useDrag(() => ({
      type: IssueDragType,
      item: issue,
      collect: (monitor: DragSourceMonitor) => ({
         isDragging: monitor.isDragging(),
      }),
   }));

   // Use empty image as drag preview (we'll create a custom one with DragLayer)
   useEffect(() => {
      preview(getEmptyImage(), { captureDraggingState: true });
   }, [preview]);

   // Cards are not drop targets: the column handles the drop, wherever it lands.
   drag(ref);

   return (
      <ContextMenu>
         <ContextMenuTrigger asChild>
            <motion.div
               ref={ref}
               className={cn(
                  'group w-full p-3 bg-background rounded-md shadow-xs border border-border/50 cursor-default',
                  isSelected && 'border-primary/70 bg-primary/[0.03]',
                  isFocused && 'ring-1 ring-primary/40'
               )}
               layoutId={`issue-grid-${issue.identifier}`}
               data-issue-selection-id={issue.identifier}
               onMouseEnter={() => onFocusIssue?.(issue.identifier)}
               onFocusCapture={() => onFocusIssue?.(issue.identifier)}
               style={{
                  opacity: isDragging ? 0.5 : 1,
                  cursor: isDragging ? 'grabbing' : 'default',
               }}
            >
               <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                     {onToggleSelection && (
                        <button
                           type="button"
                           role="checkbox"
                           aria-checked={isSelected}
                           aria-label={t('selectIdentifier', { identifier: issue.identifier })}
                           disabled={selectionDisabled}
                           onMouseDown={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                           }}
                           onClick={(event) => {
                              event.stopPropagation();
                              onToggleSelection(issue.identifier, event.shiftKey);
                           }}
                           className={cn(
                              'flex size-4 shrink-0 items-center justify-center rounded border border-muted-foreground/40 text-primary opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 disabled:cursor-not-allowed',
                              (isSelected || selectionDisabled) && 'opacity-100',
                              isSelected && 'border-primary bg-primary/10'
                           )}
                        >
                           {isSelected && <Check className="size-3" aria-hidden="true" />}
                        </button>
                     )}
                     {displayProperties.priority && (
                        <PrioritySelector priority={issue.priority} issueId={issue.id} />
                     )}
                     {displayProperties.id && (
                        <span className="text-xs text-muted-foreground font-medium">
                           {issue.identifier}
                        </span>
                     )}
                  </div>
                  {displayProperties.status && (
                     <StatusSelector
                        status={issue.status}
                        issueId={issue.id}
                        teamId={issue.teamId}
                     />
                  )}
               </div>
               <Link href={`/${orgId ?? ''}/issue/${issue.identifier}`}>
                  <h3 className="text-sm font-semibold mb-3 line-clamp-2">{issue.title}</h3>
               </Link>
               <div className="flex flex-wrap gap-1.5 mb-3 min-h-[1.5rem]">
                  {displayProperties.labels && <LabelBadge label={issue.labels} />}
                  {displayProperties.project && issue.project && (
                     <ProjectBadge project={issue.project} />
                  )}
                  {displayProperties.timeInStatus && formatTimeInStatus(issue.statusChangedAt) && (
                     <span className="text-xs text-muted-foreground" title={t('timeInStatus')}>
                        {formatTimeInStatus(issue.statusChangedAt)}
                     </span>
                  )}
                  {displayProperties.updated && issue.updatedAt && (
                     <span className="text-xs text-muted-foreground" title={tCommon('updated')}>
                        {formatDate(new Date(issue.updatedAt), 'MMM dd')}
                     </span>
                  )}
               </div>
               <div className="flex items-center justify-between mt-auto pt-2">
                  {displayProperties.created ? (
                     <span className="text-xs text-muted-foreground">
                        {formatDate(new Date(issue.createdAt), 'MMM dd')}
                     </span>
                  ) : (
                     <span />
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
