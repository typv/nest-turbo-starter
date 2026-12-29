'use client';

import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { renderProjectIcon } from '@/lib/project-utils';
import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
   ContextMenuContent,
   ContextMenuGroup,
   ContextMenuItem,
   ContextMenuSeparator,
   ContextMenuSub,
   ContextMenuSubContent,
   ContextMenuSubTrigger,
} from '@/components/ui/context-menu';
import {
   CircleCheck,
   User,
   BarChart3,
   Tag,
   Folder,
   CalendarClock,
   Flag,
   Trash2,
   CheckCircle2,
   Clock,
   Clipboard,
   Bell,
   BellOff,
   RotateCw,
   CopyPlus,
} from 'lucide-react';
import React, { useState } from 'react';
import { useIssuesStore } from '@/store/issues-store';
import type { Issue } from '@/mock-data/issues';
import { buildIssueCopyDraft } from '@/lib/issue-copy';
import { useCreateIssueStore } from '@/store/create-issue-store';
import { useIssueStatuses } from '@/hooks/queries/use-issue-statuses-query';
import { workflowStatuses } from '@/lib/issue-statuses';
import { priorities } from '@/lib/priority-catalog';
import { useMembers } from '@/hooks/queries/use-members-query';
import { useLabels } from '@/hooks/queries/use-labels-query';
import { useProjects } from '@/hooks/queries/use-projects-query';
import { useCycles } from '@/hooks/queries/use-cycles-query';
import { useDeleteIssue, useToggleIssueSubscription } from '@/hooks/queries/use-issues-query';
import { CyclePlayIcon } from '@/components/common/cycles/cycle-line';
import type { User as UserModel } from '@/mock-data/users';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';

interface IssueContextMenuProps {
   issue?: Issue;
}

export function IssueContextMenu({ issue }: IssueContextMenuProps) {
   const { priorityLabel } = useCatalogLabels();
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const issueId = issue?.id;
   const {
      updateIssueStatus,
      updateIssuePriority,
      updateIssueAssignee,
      updateIssueProject,
      updateIssue,
   } = useIssuesStore();
   const membersQuery = useMembers();
   const labelsQuery = useLabels('issue');
   const projectsQuery = useProjects();
   const cyclesQuery = useCycles(issue?.teamId, { requireTeamId: true });
   const issueStatusesQuery = useIssueStatuses(issue?.teamId);
   const status = workflowStatuses(issueStatusesQuery.data);
   const { data: members = [] } = membersQuery;
   const { data: labels = [] } = labelsQuery;
   const { data: projects = [] } = projectsQuery;
   const { data: cycles = [] } = cyclesQuery;
   const failedQuery = [
      membersQuery,
      labelsQuery,
      projectsQuery,
      cyclesQuery,
      issueStatusesQuery,
   ].find((query) => query.isError);
   const deleteIssueMutation = useDeleteIssue();
   const subscriptionMutation = useToggleIssueSubscription();
   const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

   const handleStatusChange = (statusId: string) => {
      if (!issueId) return;
      const newStatus = status.find((s) => s.id === statusId);
      if (newStatus) {
         updateIssueStatus(issueId, newStatus);
         toast.success(t('statusUpdatedToName', { name: newStatus.name }));
      }
   };

   const handlePriorityChange = (priorityId: string) => {
      if (!issueId) return;
      const newPriority = priorities.find((p) => p.id === priorityId);
      if (newPriority) {
         updateIssuePriority(issueId, newPriority);
         toast.success(t('priorityUpdatedToName', { name: priorityLabel(newPriority) }));
      }
   };

   const handleAssigneeChange = (userId: string | null) => {
      if (!issueId) return;
      const newAssignee = userId
         ? (members.find((u) => u.id === userId) as unknown as UserModel) || null
         : null;
      updateIssueAssignee(issueId, newAssignee);
      toast.success(
         newAssignee ? t('assignedToName', { name: newAssignee.name }) : tCommon('unassigned')
      );
   };

   const handleLabelToggle = (labelId: string) => {
      if (!issueId || !issue) return;
      const label = labels.find((l) => l.id === labelId);
      if (!label) return;

      const hasLabel = issue.labels.some((l) => l.id === labelId);
      const updatedLabels = hasLabel
         ? issue.labels.filter((l) => l.id !== labelId)
         : [...issue.labels, label];

      updateIssue(issueId, { labels: updatedLabels });
      toast.success(
         hasLabel
            ? t('removedLabelName', { name: label.name })
            : t('addedLabelName', { name: label.name })
      );
   };

   const handleProjectChange = (projectId: string | null) => {
      if (!issueId) return;
      const newProject = projectId ? projects.find((p) => p.id === projectId) : undefined;
      updateIssueProject(issueId, newProject);
      toast.success(
         newProject ? t('projectSetToName', { name: newProject.name }) : t('projectRemoved')
      );
   };

   const handleCycleChange = (cycleId: string) => {
      if (!issueId) return;
      const newCycle = cycles.find((c) => c.id === cycleId);
      updateIssue(issueId, { cycleId });
      toast.success(newCycle ? t('cycleSetToName', { name: newCycle.name }) : t('cycleRemoved'));
   };

   const handleSetDueDate = () => {
      if (!issueId) return;
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + 7);
      updateIssue(issueId, { dueDate: dueDate.toISOString() });
      toast.success(t('dueDateSetTo7'));
   };

   const handleMarkAs = (statusId: string) => {
      if (!issueId) return;
      const newStatus = status.find((s) => s.id === statusId);
      if (newStatus) {
         updateIssueStatus(issueId, newStatus);
         toast.success(t('markedAsName', { name: newStatus.name }));
      }
   };

   const openCreateIssue = useCreateIssueStore((state) => state.openModal);

   const handleCopy = () => {
      if (!issue) return;
      navigator.clipboard.writeText(issue.title);
      toast.success(t('copiedToClipboard'));
   };

   const handleSubscriptionToggle = () => {
      if (!issue) return;
      subscriptionMutation.mutate({
         identifier: issue.identifier,
         subscribed: !issue.isSubscribed,
      });
   };

   const handleDelete = async () => {
      if (!issue) return;
      try {
         await deleteIssueMutation.mutateAsync(issue.identifier);
         setDeleteDialogOpen(false);
      } catch {
         // Handled in mutation onError
      }
   };

   return (
      <>
         <ContextMenuContent className="w-64">
            {failedQuery && (
               <ContextMenuItem onClick={() => void failedQuery.refetch()}>
                  <RotateCw className="size-4" /> {t('retryIssueOptions')}
               </ContextMenuItem>
            )}
            <ContextMenuGroup>
               <ContextMenuSub>
                  <ContextMenuSubTrigger>
                     <CircleCheck className="mr-2 size-4" /> {tCommon('status')}
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="w-48">
                     {status.map((s) => {
                        const Icon = s.icon;
                        return (
                           <ContextMenuItem key={s.id} onClick={() => handleStatusChange(s.id)}>
                              <Icon /> {s.name}
                           </ContextMenuItem>
                        );
                     })}
                  </ContextMenuSubContent>
               </ContextMenuSub>

               <ContextMenuSub>
                  <ContextMenuSubTrigger>
                     <User className="mr-2 size-4" /> {tCommon('assignee')}
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="w-48">
                     {membersQuery.isError ? (
                        <ContextMenuItem disabled>{t('assigneesUnavailable')}</ContextMenuItem>
                     ) : (
                        <>
                           <ContextMenuItem onClick={() => handleAssigneeChange(null)}>
                              <User className="size-4" /> {tCommon('unassigned')}
                           </ContextMenuItem>
                           {members.map((user) => (
                              <ContextMenuItem
                                 key={user.id}
                                 onClick={() => handleAssigneeChange(user.id)}
                              >
                                 <Avatar className="size-4">
                                    <AvatarImage src={user.avatarUrl} alt={user.name} />
                                    <AvatarFallback>{user.name[0]}</AvatarFallback>
                                 </Avatar>
                                 {user.name}
                              </ContextMenuItem>
                           ))}
                        </>
                     )}
                  </ContextMenuSubContent>
               </ContextMenuSub>

               <ContextMenuSub>
                  <ContextMenuSubTrigger>
                     <BarChart3 className="mr-2 size-4" /> {tCommon('priority')}
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="w-48">
                     {priorities.map((priority) => (
                        <ContextMenuItem
                           key={priority.id}
                           onClick={() => handlePriorityChange(priority.id)}
                        >
                           <priority.icon className="size-4" /> {priorityLabel(priority)}
                        </ContextMenuItem>
                     ))}
                  </ContextMenuSubContent>
               </ContextMenuSub>

               <ContextMenuSub>
                  <ContextMenuSubTrigger>
                     <Tag className="mr-2 size-4" /> {tCommon('labels')}
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="w-48">
                     {labelsQuery.isError ? (
                        <ContextMenuItem disabled>{t('labelsUnavailable')}</ContextMenuItem>
                     ) : (
                        labels.map((label) => (
                           <ContextMenuItem
                              key={label.id}
                              onClick={() => handleLabelToggle(label.id)}
                           >
                              <span
                                 className="inline-block size-3 rounded-full"
                                 style={{ backgroundColor: label.color }}
                                 aria-hidden="true"
                              />
                              {label.name}
                           </ContextMenuItem>
                        ))
                     )}
                  </ContextMenuSubContent>
               </ContextMenuSub>

               <ContextMenuSub>
                  <ContextMenuSubTrigger>
                     <Folder className="mr-2 size-4" /> {tCommon('project')}
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="w-64">
                     <ContextMenuItem onClick={() => handleProjectChange(null)}>
                        <Folder className="size-4" /> {t('noProject')}
                     </ContextMenuItem>
                     {projectsQuery.isError ? (
                        <ContextMenuItem disabled>{t('projectsUnavailable')}</ContextMenuItem>
                     ) : (
                        projects.map((project) => (
                           <ContextMenuItem
                              key={project.id}
                              onClick={() => handleProjectChange(project.id)}
                           >
                              {renderProjectIcon(project.icon, 'size-4')} {project.name}
                           </ContextMenuItem>
                        ))
                     )}
                  </ContextMenuSubContent>
               </ContextMenuSub>

               <ContextMenuSub>
                  <ContextMenuSubTrigger>
                     <CyclePlayIcon className="mr-2 size-4" /> {tCommon('cycle')}
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="w-48">
                     <ContextMenuItem onClick={() => handleCycleChange('')}>
                        <CyclePlayIcon className="size-4" /> {t('noCycle')}
                     </ContextMenuItem>
                     {cyclesQuery.isError ? (
                        <ContextMenuItem disabled>{t('cyclesUnavailable')}</ContextMenuItem>
                     ) : (
                        cycles.map((cycle) => (
                           <ContextMenuItem
                              key={cycle.id}
                              onClick={() => handleCycleChange(cycle.id)}
                           >
                              <CyclePlayIcon className="size-4" /> {cycle.name}
                           </ContextMenuItem>
                        ))
                     )}
                  </ContextMenuSubContent>
               </ContextMenuSub>

               <ContextMenuItem onClick={handleSetDueDate}>
                  <CalendarClock className="size-4" /> {t('setDueDate')}
               </ContextMenuItem>

               <ContextMenuSeparator />
            </ContextMenuGroup>

            <ContextMenuSeparator />

            <ContextMenuSub>
               <ContextMenuSubTrigger>
                  <Flag className="mr-2 size-4" /> {t('markAs')}
               </ContextMenuSubTrigger>
               <ContextMenuSubContent className="w-48">
                  <ContextMenuItem onClick={() => handleMarkAs('done')}>
                     <CheckCircle2 className="size-4" /> {tCommon('completed')}
                  </ContextMenuItem>
                  <ContextMenuItem onClick={() => handleMarkAs('canceled')}>
                     <Clock className="size-4" /> {t('wontFix')}
                  </ContextMenuItem>
               </ContextMenuSubContent>
            </ContextMenuSub>

            <ContextMenuSeparator />

            <ContextMenuItem onClick={handleCopy}>
               <Clipboard className="size-4" /> {tCommon('copy')}
            </ContextMenuItem>

            <ContextMenuItem
               disabled={!issue}
               onClick={() => issue && openCreateIssue({ copyDraft: buildIssueCopyDraft(issue) })}
            >
               <CopyPlus className="size-4" /> {t('makeACopy')}
            </ContextMenuItem>

            <ContextMenuItem
               onClick={handleSubscriptionToggle}
               disabled={subscriptionMutation.isPending}
            >
               {issue?.isSubscribed ? <BellOff className="size-4" /> : <Bell className="size-4" />}
               {issue?.isSubscribed ? tCommon('unsubscribe') : tCommon('subscribe')}
            </ContextMenuItem>

            <ContextMenuItem variant="destructive" onClick={() => setDeleteDialogOpen(true)}>
               <Trash2 className="size-4" /> {t('delete')}
            </ContextMenuItem>
         </ContextMenuContent>

         <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>{t('deleteIssue')}</AlertDialogTitle>
                  <AlertDialogDescription>
                     {t('areYouSureYouWant', { identifier: issue?.identifier ?? '' })}
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                     onClick={handleDelete}
                     disabled={deleteIssueMutation.isPending}
                  >
                     {tCommon('delete')}
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
      </>
   );
}
