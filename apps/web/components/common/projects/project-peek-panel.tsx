'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { AddMilestonePopover } from './add-milestone-popover';
import {
   useProject,
   useProjectDetail,
   useToggleMilestone,
} from '@/hooks/queries/use-projects-query';
import { useTeams } from '@/hooks/queries/use-teams-query';
import { useIssues } from '@/hooks/queries/use-issues-query';
import { renderProjectStatusIcon } from '@/lib/project-status';
import { renderPriorityIcon } from '@/lib/priority-utils';
import { renderProjectIcon } from '@/lib/project-utils';
import {
   ArrowRight,
   Calendar,
   CalendarPlus,
   ChevronRight,
   Compass,
   Slack,
   Tag,
   X,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import { ProjectProgressChart } from './details/project-progress-chart';
import { ProjectMembersPicker } from './project-members-picker';
import { useTranslations } from 'use-intl';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';
import { useFormatters } from '@/i18n/use-formatters';

interface ProjectPeekPanelProps {
   projectId: string;
   onClose: () => void;
}

function PropertyRow({ label, children }: { label: string; children: React.ReactNode }) {
   return (
      <div className="flex items-center gap-4 min-h-8">
         <span className="text-sm text-muted-foreground w-24 shrink-0">{label}</span>
         <div className="flex items-center gap-1.5 text-sm min-w-0">{children}</div>
      </div>
   );
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
   return (
      <div className={`rounded-xl border bg-container shadow-lg p-4 ${className ?? ''}`}>
         {children}
      </div>
   );
}

/**
 * Floating panel opened in place when a project bar is clicked on the
 * timeline (Linear-style "peek"): header, properties, milestones and
 * progress cards stacked over the right side of the timeline.
 */
export function ProjectPeekPanel({ projectId, onClose }: ProjectPeekPanelProps) {
   const { formatDay } = useFormatters();
   const { priorityLabel } = useCatalogLabels();
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const { data: allIssues = [] } = useIssues();
   const { data: project } = useProject(projectId);
   const { data: teams = [] } = useTeams();
   const { data: detail } = useProjectDetail(projectId, Boolean(project));
   const { mutate: toggleMilestone } = useToggleMilestone();

   const issues = useMemo(
      () => allIssues.filter((issue) => issue.project?.id === projectId),
      [allIssues, projectId]
   );

   useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
         if (event.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
   }, [onClose]);

   if (!project || !detail) return null;

   const team = teams.find((candidate) => candidate.id === project.teamId);
   const started = issues.filter((issue) => issue.status.category === 'started').length;
   const completed = issues.filter((issue) => issue.status.category === 'completed').length;

   return (
      <aside className="absolute top-10 right-2 bottom-2 w-[400px] max-w-[calc(100%-1rem)] z-40 flex flex-col gap-2 overflow-y-auto">
         {/* Header */}
         <Card className="flex items-center gap-2 py-3">
            <span className="inline-flex size-6 bg-muted/50 items-center justify-center rounded shrink-0">
               {renderProjectIcon(project.icon, 'size-3.5')}
            </span>
            <Link
               href={`/${orgId}/project/${project.id}/overview`}
               className="flex-1 min-w-0 flex items-center gap-1.5 group"
               aria-label={t('openProject')}
            >
               <span className="font-medium truncate group-hover:text-foreground/80 transition-colors">
                  {project.name}
               </span>
               <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground transition-colors" />
            </Link>
            <button
               onClick={onClose}
               className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
               aria-label={t('closePanel')}
            >
               <X className="size-4" />
            </button>
         </Card>

         {/* Properties */}
         <Card>
            <div className="flex items-center justify-between mb-1.5">
               <h3 className="text-sm font-medium">{tCommon('properties')}</h3>
            </div>
            <div className="flex flex-col">
               <PropertyRow label={tCommon('status')}>
                  {renderProjectStatusIcon(project.status)}
                  <span>{project.status?.name}</span>
               </PropertyRow>
               <PropertyRow label={tCommon('priority')}>
                  {renderPriorityIcon(project.priority?.id, 'size-3.5 text-muted-foreground')}
                  <span>{project.priority && priorityLabel(project.priority)}</span>
               </PropertyRow>
               <PropertyRow label={tCommon('lead')}>
                  {project.lead ? (
                     <>
                        <Avatar className="size-5">
                           <AvatarImage src={project.lead.avatarUrl} alt={project.lead.name} />
                           <AvatarFallback>{project.lead.name[0]}</AvatarFallback>
                        </Avatar>
                        <span className="truncate max-w-40">{project.lead.name}</span>
                     </>
                  ) : (
                     <span className="text-muted-foreground">{tCommon('noLead')}</span>
                  )}
               </PropertyRow>
               <PropertyRow label={tCommon('members')}>
                  <ProjectMembersPicker
                     projectId={project.id}
                     canManage={project.canManageMembers}
                  />
               </PropertyRow>
               <PropertyRow label={tCommon('dates')}>
                  <span className="inline-flex items-center gap-1">
                     <Calendar className="size-3.5 text-muted-foreground" />
                     {formatDay(project.startDate)}
                  </span>
                  <ArrowRight className="size-3 text-muted-foreground" />
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                     <CalendarPlus className="size-3.5" />
                     {project.targetDate ? (
                        <span className="text-foreground">{formatDay(project.targetDate)}</span>
                     ) : (
                        t('target')
                     )}
                  </span>
               </PropertyRow>
               <PropertyRow label={tCommon('teams')}>
                  <span className="inline-flex items-center gap-1.5">
                     {team?.icon} {team?.name ?? project.teamId}
                  </span>
               </PropertyRow>
               <PropertyRow label={t('slack')}>
                  <span
                     className="flex items-center gap-1.5 text-muted-foreground"
                     title={t('slackIntegrationIsNotConfigured')}
                  >
                     <Slack className="size-3.5" />
                     {tCommon('unavailable')}
                  </span>
               </PropertyRow>
               <PropertyRow label={tCommon('initiatives')}>
                  {project.initiative ? (
                     <span className="truncate max-w-44">{project.initiative}</span>
                  ) : (
                     <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <Compass className="size-3.5" />
                        {tCommon('noInitiative')}
                     </span>
                  )}
               </PropertyRow>
               <PropertyRow label={tCommon('labels')}>
                  <div className="flex items-center gap-1.5">
                     {project.labels.length === 0 && (
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                           <Tag className="size-3.5" />
                           {t('addLabel')}
                        </span>
                     )}
                     {project.labels.map((label) => (
                        <span
                           key={label.id}
                           className="inline-flex items-center gap-1 text-xs border rounded-full px-2 py-0.5"
                        >
                           <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: label.color }}
                           />
                           {label.name}
                        </span>
                     ))}
                  </div>
               </PropertyRow>
            </div>
         </Card>

         {/* Milestones */}
         <Card>
            <div className="flex items-center justify-between mb-2">
               <h3 className="text-sm font-medium">{tCommon('milestones')}</h3>
               <AddMilestonePopover projectId={projectId} />
            </div>
            {detail.milestones.length === 0 ? (
               <p className="text-xs text-muted-foreground">{t('addMilestonesToOrganizeWork')}</p>
            ) : (
               <div className="flex flex-col gap-1.5">
                  {detail.milestones.map((milestone) => (
                     <button
                        key={milestone.id}
                        onClick={() => toggleMilestone({ projectId, milestoneId: milestone.id })}
                        className="flex items-center justify-between gap-2 text-sm text-left hover:bg-sidebar/50 rounded px-1 -mx-1"
                     >
                        <span
                           className={
                              milestone.completed
                                 ? 'line-through text-muted-foreground truncate'
                                 : 'truncate'
                           }
                        >
                           {milestone.name}
                        </span>
                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                           {formatDay(milestone.targetDate)}
                        </span>
                     </button>
                  ))}
               </div>
            )}
         </Card>

         {/* Progress */}
         <Card>
            <h3 className="text-sm font-medium mb-3">{tCommon('progress')}</h3>
            <div className="grid grid-cols-3 gap-2 mb-2">
               <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                     <span className="size-2 rounded-[2px] bg-[#8f9299]" />
                     {tCommon('scope')}
                  </div>
                  <span className="text-sm font-medium">{issues.length}</span>
               </div>
               <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                     <span className="size-2 rounded-[2px] bg-[#facc15]" />
                     {tCommon('started')}
                  </div>
                  <span className="text-sm font-medium">{started}</span>
               </div>
               <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                     <span className="size-2 rounded-[2px] bg-[#6771c5]" />
                     {tCommon('completed')}
                  </div>
                  <span className="text-sm font-medium">{completed}</span>
               </div>
            </div>
            <ProjectProgressChart
               startDate={project.startDate}
               endDate={project.targetDate ?? project.startDate}
               scope={issues.length}
               started={started}
               completed={completed}
            />
         </Card>
      </aside>
   );
}
