'use client';

import type { Issue } from '@/mock-data/issues';
import type { Priority } from '@/lib/priority-catalog';
import type { Project } from '@/mock-data/projects';
import type { Status } from '@/lib/workflow-status';
import type { User } from '@/mock-data/users';
import { useIssuesStore } from '@/store/issues-store';
import { useViewStore } from '@/store/view-store';
import { useCreateIssueStore } from '@/store/create-issue-store';
import { cn } from '@/lib/utils';
import { Plus } from 'lucide-react';
import { FC, ReactNode, useRef } from 'react';
import { useDrop } from 'react-dnd';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '../../ui/button';
import { IssueDragType, IssueGrid } from './issue-grid';
import { IssueLine } from './issue-line';
import type { CreateIssueOptions } from '@/store/create-issue-store';
import { useTranslations } from 'use-intl';

/**
 * Generic descriptor of an issue group. Groups are usually statuses but the
 * "Display" settings also allow grouping by assignee / priority / project.
 */
const DROP_LABELS = {
   status: 'dropToUpdateStatus',
   priority: 'dropToUpdatePriority',
   assignee: 'dropToUpdateAssignee',
   project: 'dropToUpdateProject',
   milestone: 'dropToUpdateMilestone',
} as const;

export interface IssueGroupDescriptor {
   id: string;
   name: string;
   color: string;
   icon: ReactNode;
   /** Which field this column represents; enables board drop for that field. */
   groupBy?: keyof typeof DROP_LABELS;
   status?: Status;
   priority?: Priority;
   assignee?: User | null;
   project?: Project;
   projectId?: string;
   milestone?: string | null;
}

interface GroupIssuesProps {
   group: IssueGroupDescriptor;
   /** Issues of the group, already sorted upstream. */
   issues: Issue[];
   count: number;
   selectedIssueIds: Set<string>;
   focusedIssueId: string | null;
   selectionDisabled: boolean;
   onToggleSelection: (issueId: string, extendRange: boolean) => void;
   onFocusIssue: (issueId: string) => void;
   contextOptions?: CreateIssueOptions;
}

export function GroupIssues({
   group,
   issues,
   count,
   selectedIssueIds,
   focusedIssueId,
   selectionDisabled,
   onToggleSelection,
   onFocusIssue,
   contextOptions,
}: GroupIssuesProps) {
   const { viewType } = useViewStore();
   const isViewTypeGrid = viewType === 'grid';
   const { openModal } = useCreateIssueStore();

   return (
      <div
         className={cn(
            'bg-conainer',
            isViewTypeGrid
               ? 'overflow-hidden rounded-md h-full flex-shrink-0 w-[348px] flex flex-col'
               : ''
         )}
      >
         <div
            className={cn(
               'sticky top-0 z-10 bg-container w-full',
               isViewTypeGrid ? 'rounded-t-md h-[50px]' : 'h-10 px-2 pt-1'
            )}
         >
            <div
               className={cn(
                  'w-full h-full flex items-center justify-between',
                  isViewTypeGrid ? 'px-3' : 'px-4 rounded-lg bg-foreground/[0.04]'
               )}
            >
               <div className="flex items-center gap-2">
                  {group.icon}
                  <span className="text-sm font-medium">{group.name}</span>
                  <span className="text-sm text-muted-foreground">{count}</span>
               </div>

               <Button
                  className="size-6"
                  size="icon"
                  variant="ghost"
                  onClick={(e) => {
                     e.stopPropagation();
                     openModal({
                        ...contextOptions,
                        status: group.status ?? contextOptions?.status,
                        project:
                           group.groupBy === 'project'
                              ? (group.project ?? null)
                              : (group.project ?? contextOptions?.project),
                        milestone:
                           group.groupBy === 'milestone'
                              ? group.milestone
                              : contextOptions?.milestone,
                     });
                  }}
               >
                  <Plus className="size-4" />
               </Button>
            </div>
         </div>

         {viewType === 'list' ? (
            <div className="space-y-0">
               {issues.map((issue) => (
                  <IssueLine
                     key={issue.id}
                     issue={issue}
                     layoutId={true}
                     isSelected={selectedIssueIds.has(issue.identifier)}
                     isFocused={focusedIssueId === issue.identifier}
                     selectionDisabled={selectionDisabled}
                     onToggleSelection={onToggleSelection}
                     onFocusIssue={onFocusIssue}
                  />
               ))}
            </div>
         ) : (
            <IssueGridList
               issues={issues}
               group={group}
               selectedIssueIds={selectedIssueIds}
               focusedIssueId={focusedIssueId}
               selectionDisabled={selectionDisabled}
               onToggleSelection={onToggleSelection}
               onFocusIssue={onFocusIssue}
            />
         )}
      </div>
   );
}

interface IssueGridListProps {
   issues: Issue[];
   group: IssueGroupDescriptor;
   selectedIssueIds: Set<string>;
   focusedIssueId: string | null;
   selectionDisabled: boolean;
   onToggleSelection: (issueId: string, extendRange: boolean) => void;
   onFocusIssue: (issueId: string) => void;
}

const IssueGridList: FC<IssueGridListProps> = ({
   issues,
   group,
   selectedIssueIds,
   focusedIssueId,
   selectionDisabled,
   onToggleSelection,
   onFocusIssue,
}) => {
   const t = useTranslations('issues');

   const ref = useRef<HTMLDivElement>(null);
   const {
      updateIssue,
      updateIssueStatus,
      updateIssuePriority,
      updateIssueAssignee,
      updateIssueProject,
   } = useIssuesStore();

   // Set up drop functionality to accept only issue items.
   const [{ isOver }, drop] = useDrop(() => ({
      accept: IssueDragType,
      canDrop: () => group.groupBy !== undefined,
      drop(item: Issue, monitor) {
         if (monitor.didDrop()) return;
         switch (group.groupBy) {
            case 'status':
               if (group.status && item.status.id !== group.status.id) {
                  updateIssueStatus(item.id, group.status);
               }
               break;
            case 'priority':
               if (group.priority && item.priority.id !== group.priority.id) {
                  updateIssuePriority(item.id, group.priority);
               }
               break;
            case 'assignee':
               if (item.assignee?.id !== group.assignee?.id) {
                  updateIssueAssignee(item.id, group.assignee ?? null);
               }
               break;
            case 'project':
               if (item.project?.id !== group.project?.id) {
                  updateIssueProject(item.id, group.project);
               }
               break;
            case 'milestone':
               if (
                  group.projectId &&
                  item.project?.id === group.projectId &&
                  item.milestone !== group.milestone
               ) {
                  updateIssue(item.id, { milestone: group.milestone ?? '' });
               }
               break;
         }
      },
      collect: (monitor) => ({
         isOver: !!monitor.isOver() && !!monitor.canDrop(),
      }),
   }));
   drop(ref);

   return (
      <div
         ref={ref}
         className="flex-1 h-full overflow-y-auto p-2 space-y-2 bg-zinc-50/50 dark:bg-zinc-900/50 relative"
      >
         <AnimatePresence>
            {isOver && (
               <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.1 }}
                  className="fixed top-0 left-0 right-0 bottom-0 z-10 flex items-center justify-center pointer-events-none bg-background/90"
                  style={{
                     width: ref.current?.getBoundingClientRect().width || '100%',
                     height: ref.current?.getBoundingClientRect().height || '100%',
                     transform: `translate(${ref.current?.getBoundingClientRect().left || 0}px, ${ref.current?.getBoundingClientRect().top || 0}px)`,
                  }}
               >
                  <div className="bg-background border border-border rounded-md p-3 shadow-md max-w-[90%]">
                     <p className="text-sm font-medium text-center">
                        {group.groupBy && t(DROP_LABELS[group.groupBy])}
                     </p>
                  </div>
               </motion.div>
            )}
         </AnimatePresence>
         {issues.map((issue) => (
            <IssueGrid
               key={issue.id}
               issue={issue}
               isSelected={selectedIssueIds.has(issue.identifier)}
               isFocused={focusedIssueId === issue.identifier}
               selectionDisabled={selectionDisabled}
               onToggleSelection={onToggleSelection}
               onFocusIssue={onFocusIssue}
            />
         ))}
      </div>
   );
};
