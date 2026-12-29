'use client';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { Project } from '@/mock-data/projects';
import {
   groupProjectMilestoneMarkers,
   projectMilestoneTimelineDate,
} from '@/lib/project-milestone-timeline';
import { parseISO } from 'date-fns';
import { useFormatters } from '@/i18n/use-formatters';
import { Diamond } from 'lucide-react';
import { useTranslations } from 'use-intl';

interface ProjectTimelineMilestonesProps {
   project: Project;
   monthWidth: number;
   offsetFor: (date: string, monthWidth: number) => number;
}

function milestoneMarkerColor(completed: boolean, focused: boolean): string {
   if (completed) return 'text-emerald-600 fill-emerald-500';
   if (focused) return 'text-amber-500 fill-amber-400';
   return 'text-muted-foreground fill-muted-foreground/70';
}

export function ProjectTimelineMilestones({
   project,
   monthWidth,
   offsetFor,
}: ProjectTimelineMilestonesProps) {
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');
   const formatters = useFormatters();
   const formatDate = (date: string) => formatters.formatDate(parseISO(date), 'MMM d, yyyy');

   const groups = groupProjectMilestoneMarkers(project.milestones ?? [], (date) =>
      offsetFor(date, monthWidth)
   );

   if (groups.length === 0) return null;

   return (
      <div className="pointer-events-none absolute inset-0 z-[11]">
         {groups.map((group) => {
            const dateLabels = group.milestones
               .map(projectMilestoneTimelineDate)
               .filter((date): date is string => Boolean(date));
            const groupDate = dateLabels[0];
            const label =
               group.milestones.length === 1
                  ? `${project.name}: ${group.milestones[0].name}`
                  : t('milestonesForProject', {
                       count: group.milestones.length,
                       name: project.name,
                    });

            return (
               <Popover key={group.key}>
                  <PopoverTrigger asChild>
                     <button
                        type="button"
                        aria-label={
                           groupDate
                              ? t('milestoneMarkerOnDate', { label, date: formatDate(groupDate) })
                              : t('milestoneMarker', { label })
                        }
                        title={`${label}${groupDate ? ` · ${formatDate(groupDate)}` : ''}`}
                        className="pointer-events-auto absolute top-1/2 flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-container shadow-sm ring-1 ring-border/70 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        style={{ left: group.position }}
                     >
                        {group.milestones.length === 1 ? (
                           <Diamond
                              aria-hidden="true"
                              className={`size-3.5 ${milestoneMarkerColor(
                                 group.milestones[0].completed,
                                 group.milestones[0].isFocused ?? false
                              )}`}
                           />
                        ) : (
                           <span className="text-[10px] font-semibold text-foreground">
                              {group.milestones.length}
                           </span>
                        )}
                     </button>
                  </PopoverTrigger>
                  <PopoverContent align="center" className="w-72 p-3">
                     <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {t('projectMilestones')}
                     </p>
                     <div className="mt-2 flex flex-col gap-3">
                        {group.milestones.map((milestone) => {
                           const date = projectMilestoneTimelineDate(milestone);
                           const state = milestone.completed
                              ? tCommon('completed')
                              : milestone.isFocused
                                ? t('currentFocus')
                                : t('upcoming');

                           return (
                              <div key={milestone.id} className="flex items-start gap-2">
                                 <Diamond
                                    aria-hidden="true"
                                    className={`mt-0.5 size-3.5 shrink-0 ${milestoneMarkerColor(
                                       milestone.completed,
                                       milestone.isFocused ?? false
                                    )}`}
                                 />
                                 <div className="min-w-0">
                                    <p className="text-sm font-medium">{milestone.name}</p>
                                    <p className="text-xs text-muted-foreground">
                                       {state}
                                       {date ? ` · ${formatDate(date)}` : ''}
                                       {milestone.progress !== undefined
                                          ? ` · ${t('percentComplete', { percent: milestone.progress })}`
                                          : ''}
                                    </p>
                                    {milestone.description && (
                                       <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">
                                          {milestone.description}
                                       </p>
                                    )}
                                 </div>
                              </div>
                           );
                        })}
                     </div>
                  </PopoverContent>
               </Popover>
            );
         })}
      </div>
   );
}
