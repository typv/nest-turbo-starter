'use client';

import type { IssueDetail } from '@/mock-data/issue-details';
import type { Issue } from '@/mock-data/issues';
import type { LabelInterface } from '@/mock-data/labels';
import { ArrowUpRight, GitPullRequestArrow } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AssigneeUser } from '../assignee-user';
import { CycleSelector } from '../cycle-selector';
import { LabelBadge } from '../label-badge';
import { PrioritySelector } from '../priority-selector';
import { EstimateSelector } from '../estimate-selector';
import { StatusSelector } from '../status-selector';
import { LabelSelector } from '@/components/layout/sidebar/create-new-issue/label-selector';
import { RelationSelector } from '../relation-selector';
import { ProjectSelector } from '@/components/layout/sidebar/create-new-issue/project-selector';
import { MilestoneSelector } from '../milestone-selector';
import { IssueRefRow } from './content-blocks';
import { useDeleteIssueRelation, useUpdateIssue } from '@/hooks/queries/use-issues-query';
import { buildMilestoneQuickFilterHref } from '@/lib/issue-filter-query';
import { useTranslations } from 'use-intl';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';

interface IssuePropertiesPanelProps {
   issue: Issue;
   detail: IssueDetail;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
   return (
      <div>
         <h3 className="text-xs font-medium text-muted-foreground mb-2">{title}</h3>
         {children}
      </div>
   );
}

/**
 * Right sidebar of the issue page: editable properties (status, priority,
 * assignee), cycle, labels, project + milestone, relations and linked PRs.
 */
export function IssuePropertiesPanel({ issue, detail }: IssuePropertiesPanelProps) {
   const { priorityLabel } = useCatalogLabels();
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const updateIssueMutation = useUpdateIssue();
   const deleteRelationMutation = useDeleteIssueRelation();

   const handleLabelsChange = (newLabels: LabelInterface[]) => {
      updateIssueMutation.mutate({
         identifier: issue.identifier,
         data: { labelIds: newLabels.map((label) => label.id) },
      });
   };

   return (
      <div className="flex flex-col gap-7">
         <Section title={tCommon('properties')}>
            <div className="flex flex-col gap-1.5">
               <div className="flex items-center gap-1.5 -ml-1.5">
                  <StatusSelector status={issue.status} issueId={issue.id} teamId={issue.teamId} />
                  <span className="text-sm">{issue.status.name}</span>
               </div>
               <div className="flex items-center gap-1.5 -ml-1.5">
                  <PrioritySelector priority={issue.priority} issueId={issue.id} />
                  <span className="text-sm">{priorityLabel(issue.priority)}</span>
               </div>
               <div className="flex items-center gap-1.5 -ml-1.5">
                  <EstimateSelector
                     estimate={issue.estimate}
                     settings={issue.estimateSettings}
                     onChange={(estimate) =>
                        updateIssueMutation.mutate({
                           identifier: issue.identifier,
                           data: { estimate },
                        })
                     }
                  />
               </div>
               <div className="flex items-center gap-2 mt-0.5">
                  <AssigneeUser user={issue.assignee} issueIdentifier={issue.identifier} />
                  <span className="text-sm">
                     {issue.assignee ? issue.assignee.name : t('assign')}
                  </span>
               </div>
               <div className="flex items-center -ml-1.5 mt-0.5">
                  <CycleSelector cycleId={issue.cycleId} issueId={issue.id} teamId={issue.teamId} />
               </div>
            </div>
         </Section>

         <Section title={tCommon('labels')}>
            <div className="flex items-center flex-wrap gap-1.5">
               <LabelBadge label={issue.labels} />
               <LabelSelector selectedLabels={issue.labels} onChange={handleLabelsChange} />
            </div>
         </Section>

         <Section title={tCommon('project')}>
            <ProjectSelector
               project={issue.project}
               teamId={issue.teamId}
               onChange={(project) => {
                  if (project?.id === issue.project?.id) return;
                  updateIssueMutation.mutate({
                     identifier: issue.identifier,
                     data: { projectId: project?.id ?? null, milestone: null },
                  });
               }}
            />
            {issue.project && (
               <div className="flex items-center gap-1.5 mt-1.5 pl-6">
                  <MilestoneSelector
                     projectId={issue.project.id}
                     value={detail.milestone}
                     onChange={(milestone) =>
                        updateIssueMutation.mutate({
                           identifier: issue.identifier,
                           data: { milestone: milestone ?? null },
                        })
                     }
                  />
                  {detail.milestone && (
                     <Link
                        href={buildMilestoneQuickFilterHref(
                           orgId ?? '',
                           issue.project.id,
                           detail.milestone
                        )}
                        aria-label={t('filterProjectIssuesByMilestone', {
                           milestone: detail.milestone,
                        })}
                        title={t('openProjectIssuesWithThis')}
                        className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
                     >
                        <ArrowUpRight className="size-3.5" />
                     </Link>
                  )}
               </div>
            )}
         </Section>

         <Section title={t('relations')}>
            <div className="flex flex-col gap-1.5">
               {detail.relations?.map((relation) => (
                  <div key={relation.id} className="flex items-center gap-2 text-sm min-w-0 group">
                     <span className="text-xs text-muted-foreground shrink-0">
                        {relation.relationType === 'blocked_by'
                           ? t('blockedBy')
                           : relation.relationType === 'blocks'
                             ? t('blocks')
                             : relation.relationType === 'duplicate_of'
                               ? t('duplicateOf')
                               : t('related')}
                     </span>
                     <IssueRefRow identifier={relation.identifier} />
                     <button
                        type="button"
                        className="ml-auto hidden group-hover:inline text-[11px] text-muted-foreground hover:text-destructive"
                        onClick={() => {
                           if (window.confirm(t('removeThisIssueRelation'))) {
                              deleteRelationMutation.mutate({
                                 identifier: issue.identifier,
                                 relationId: relation.id,
                              });
                           }
                        }}
                        disabled={deleteRelationMutation.isPending}
                     >
                        {t('remove')}
                     </button>
                  </div>
               ))}
               <RelationSelector issueIdentifier={issue.identifier} teamId={issue.teamId || ''} />
            </div>
         </Section>

         {detail.prLinks && detail.prLinks.length > 0 && (
            <Section title={t('diffs')}>
               <div className="flex flex-col gap-1">
                  {detail.prLinks.map((pr) => (
                     <div key={pr.id} className="flex items-center gap-2 text-sm min-w-0">
                        <GitPullRequestArrow
                           className={
                              'size-3.5 shrink-0 ' +
                              (pr.status === 'merged' ? 'text-purple-400' : 'text-green-500')
                           }
                        />
                        <span className="text-muted-foreground shrink-0">{pr.id}</span>
                        <span className="truncate">{pr.title}</span>
                        <span className="ml-auto shrink-0 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-accent text-muted-foreground">
                           {pr.status}
                        </span>
                     </div>
                  ))}
               </div>
            </Section>
         )}
      </div>
   );
}
