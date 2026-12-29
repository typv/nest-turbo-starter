'use client';

import {
   Command,
   CommandEmpty,
   CommandInput,
   CommandItem,
   CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
   useCreateProjectDependency,
   useDeleteProjectDependency,
   useProjects,
} from '@/hooks/queries/use-projects-query';
import type { Project } from '@/mock-data/projects';
import QueryErrorState from '@/components/common/query-error-state';
import { cn } from '@/lib/utils';
import { ArrowUpRight, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

type Relation = 'blocked-by' | 'blocking';

const relationLabels: Record<Relation, MessageKey<'projects'>> = {
   'blocked-by': 'blockedBy',
   'blocking': 'blocking',
};

function DependencyRow({
   project,
   relation,
   relatedProjectIds,
   projects,
   canAdd,
   loadingProjects,
   onRemove,
   removing,
}: {
   project: Project;
   relation: Relation;
   relatedProjectIds: string[];
   projects: Project[];
   canAdd: boolean;
   loadingProjects: boolean;
   onRemove: (relation: Relation, relatedProjectId: string) => void;
   removing: boolean;
}) {
   const t = useTranslations('projects');

   const { orgId } = useParams<{ orgId: string }>();
   const relatedProjects = relatedProjectIds.map((id) => ({
      id,
      name:
         projects.find((candidate) => candidate.id === id)?.name ??
         (loadingProjects ? t('loadingProject') : t('project')),
   }));
   const availableProjects = projects.filter(
      (candidate) => candidate.id !== project.id && !relatedProjectIds.includes(candidate.id)
   );
   const [open, setOpen] = useState(false);
   const createDependency = useCreateProjectDependency();

   const selectProject = (relatedProjectId: string) => {
      createDependency.mutate(
         { projectId: project.id, relation, relatedProjectId },
         { onSuccess: () => setOpen(false) }
      );
   };

   return (
      <div className="flex items-start gap-3 py-1.5">
         <span className="w-24 shrink-0 pt-1 text-xs text-muted-foreground">
            {t(relationLabels[relation])}
         </span>
         <div className="flex min-w-0 flex-1 flex-col gap-1">
            {relatedProjects.map((related) => (
               <div key={related.id} className="group flex min-w-0 items-center gap-1">
                  <Link
                     href={`/${orgId}/project/${related.id}/overview`}
                     aria-label={t('openName', { name: related.name })}
                     className="inline-flex min-w-0 items-center gap-1 rounded px-1 py-0.5 text-xs hover:bg-accent hover:text-foreground"
                  >
                     <span className="truncate">{related.name}</span>
                     <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" />
                  </Link>
                  <button
                     type="button"
                     aria-label={t('removeRelationshipWithName', {
                        value: t(relationLabels[relation]),
                        name: related.name,
                     })}
                     disabled={removing}
                     onClick={() => onRemove(relation, related.id)}
                     className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground focus:opacity-100 group-hover:opacity-100 disabled:opacity-50"
                  >
                     <X className="size-3" />
                  </button>
               </div>
            ))}
            <Popover open={open} onOpenChange={setOpen}>
               <PopoverTrigger asChild>
                  <button
                     type="button"
                     aria-label={t('addProject3', { value: t(relationLabels[relation]) })}
                     disabled={!canAdd || createDependency.isPending}
                     title={loadingProjects ? t('loadingProjects') : undefined}
                     className="inline-flex w-fit items-center gap-1 rounded px-1 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  >
                     <Plus className="size-3" />
                     {t('addProject2')}
                  </button>
               </PopoverTrigger>
               <PopoverContent align="start" className="w-72 p-0">
                  <Command>
                     <CommandInput placeholder={t('searchProjects')} />
                     <CommandList>
                        <CommandEmpty>{t('noProjectsFound')}</CommandEmpty>
                        {availableProjects.map((candidate) => (
                           <CommandItem
                              key={candidate.id}
                              value={`${candidate.name} ${candidate.id}`}
                              disabled={createDependency.isPending}
                              onSelect={() => selectProject(candidate.id)}
                           >
                              <span className="truncate">{candidate.name}</span>
                           </CommandItem>
                        ))}
                     </CommandList>
                  </Command>
               </PopoverContent>
            </Popover>
         </div>
      </div>
   );
}

/** Edit the two directions of the end-to-start project dependency relation. */
export function ProjectDependencies({
   project,
   compact = false,
}: {
   project: Project;
   compact?: boolean;
}) {
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const projectsQuery = useProjects();
   const projects = projectsQuery.data ?? [];
   const deleteDependency = useDeleteProjectDependency();
   const canAdd = projectsQuery.isSuccess;

   return (
      <section
         aria-label={t('projectDependencies')}
         aria-busy={projectsQuery.isLoading}
         className={cn(compact ? 'mt-2' : 'border-b px-5 py-4', 'flex flex-col gap-1')}
      >
         <h3 className={cn('text-sm font-medium', compact && 'sr-only')}>
            {tCommon('dependencies')}
         </h3>
         {projectsQuery.isError && (
            <QueryErrorState
               subject={t('projectsForDependencySelection')}
               error={projectsQuery.error}
               onRetry={() => void projectsQuery.refetch()}
               compact
            />
         )}
         <DependencyRow
            project={project}
            relation="blocked-by"
            relatedProjectIds={project.blockedByIds ?? []}
            projects={projects}
            canAdd={canAdd}
            loadingProjects={projectsQuery.isLoading}
            removing={deleteDependency.isPending}
            onRemove={(relation, relatedProjectId) =>
               deleteDependency.mutate({ projectId: project.id, relation, relatedProjectId })
            }
         />
         <DependencyRow
            project={project}
            relation="blocking"
            relatedProjectIds={project.blockingIds ?? []}
            projects={projects}
            canAdd={canAdd}
            loadingProjects={projectsQuery.isLoading}
            removing={deleteDependency.isPending}
            onRemove={(relation, relatedProjectId) =>
               deleteDependency.mutate({ projectId: project.id, relation, relatedProjectId })
            }
         />
      </section>
   );
}
