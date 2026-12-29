'use client';

import { format } from 'date-fns';
import type { Project } from '@/mock-data/projects';
import { PROJECT_TIMESTAMP_COLUMNS, useProjectsDisplayStore } from '@/store/projects-display-store';
import { useUpdateProject } from '@/hooks/queries/use-projects-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { renderProjectIcon } from '@/lib/project-utils';
import { HealthPopover } from './health-popover';
import { PrioritySelector } from './priority-selector';
import { LeadSelector } from './lead-selector';
import { StatusWithPercent } from './status-with-percent';
import { DatePicker } from './date-picker';
import { useFormatters } from '@/i18n/use-formatters';

interface ProjectLineProps {
   project: Project;
}

export default function ProjectLine({ project }: ProjectLineProps) {
   const { formatDate } = useFormatters();
   const { orgId } = useParams<{ orgId: string }>();
   const { displayProperties } = useProjectsDisplayStore();
   const issueCount = project.issueCount ?? 0;

   const updateProjectMutation = useUpdateProject();
   const handlePriorityChange = (priorityId: string) =>
      updateProjectMutation.mutate({
         id: project.id,
         payload: { priorityId } as unknown as Partial<Project>,
      });
   const handleLeadChange = (leadId: string) =>
      updateProjectMutation.mutate({
         id: project.id,
         payload: { leadId } as unknown as Partial<Project>,
      });
   const handleStatusChange = (statusId: string) =>
      updateProjectMutation.mutate({
         id: project.id,
         payload: { statusId } as unknown as Partial<Project>,
      });
   const handleStartDateChange = (date: Date | undefined) =>
      updateProjectMutation.mutate({
         id: project.id,
         payload: {
            startDate: date ? format(date, 'yyyy-MM-dd') : undefined,
         } as unknown as Partial<Project>,
      });
   const handleTargetDateChange = (date: Date | undefined) =>
      updateProjectMutation.mutate({
         id: project.id,
         payload: {
            targetDate: date ? format(date, 'yyyy-MM-dd') : undefined,
         } as unknown as Partial<Project>,
      });

   return (
      <div className="w-full flex items-center h-10 px-6 hover:bg-foreground/[0.03] text-sm">
         <div className="flex-1 min-w-0 flex items-center gap-2">
            <div className="relative">
               <div className="inline-flex size-5 items-center justify-center shrink-0">
                  {renderProjectIcon(project.icon, 'size-4')}
               </div>
            </div>
            <div className="flex flex-col items-start overflow-hidden">
               <Link
                  href={`/${orgId}/project/${project.id}/overview`}
                  className="font-medium truncate w-full hover:underline underline-offset-2"
               >
                  {project.name}
               </Link>
            </div>
            {displayProperties.labels &&
               project.labels.map((label) => (
                  <span
                     key={label.id}
                     className="hidden lg:inline-flex items-center gap-1 text-[11px] border rounded-full px-1.5 py-px text-muted-foreground shrink-0"
                  >
                     <span
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: label.color }}
                     />
                     {label.name}
                  </span>
               ))}
         </div>

         {displayProperties.health && (
            <div className="hidden sm:block w-[120px] shrink-0">
               <HealthPopover project={project} />
            </div>
         )}
         {displayProperties.priority && (
            <div className="hidden md:block w-[70px] shrink-0">
               <PrioritySelector
                  priority={project.priority}
                  onPriorityChange={handlePriorityChange}
               />
            </div>
         )}
         {displayProperties.lead && (
            <div className="hidden xl:block w-[130px] shrink-0">
               <LeadSelector
                  lead={project.lead}
                  onLeadChange={handleLeadChange}
                  readOnly={!project.canManageMembers}
               />
            </div>
         )}
         {displayProperties.startDate && (
            <div className="hidden xl:block w-[110px] shrink-0">
               <DatePicker
                  date={project.startDate ? new Date(project.startDate) : undefined}
                  onDateChange={handleStartDateChange}
               />
            </div>
         )}
         {displayProperties.targetDate && (
            <div className="hidden xl:block w-[110px] shrink-0">
               <DatePicker
                  date={project.targetDate ? new Date(project.targetDate) : undefined}
                  onDateChange={handleTargetDateChange}
               />
            </div>
         )}
         {displayProperties.issues && (
            <div className="hidden xl:block w-[60px] shrink-0 text-muted-foreground text-xs pl-2.5">
               {issueCount}
            </div>
         )}
         {PROJECT_TIMESTAMP_COLUMNS.map(
            (column) =>
               displayProperties[column.key] && (
                  <div
                     key={column.key}
                     className="hidden xl:block w-[90px] shrink-0 text-muted-foreground text-xs pl-2.5"
                  >
                     {project[column.field]
                        ? formatDate(new Date(project[column.field]!), 'MMM d')
                        : '—'}
                  </div>
               )
         )}
         {displayProperties.status && (
            <div className="w-[90px] shrink-0">
               <StatusWithPercent
                  status={project.status}
                  percentComplete={project.percentComplete}
                  onStatusChange={handleStatusChange}
               />
            </div>
         )}
      </div>
   );
}
