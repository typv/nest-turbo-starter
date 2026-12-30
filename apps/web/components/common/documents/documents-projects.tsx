'use client';

import * as React from 'react';
import Link from 'next/link';
import { parseISO } from 'date-fns';
import { ChevronRight, Lock } from 'lucide-react';
import QueryErrorState from '@/components/common/query-error-state';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Skeleton } from '@/components/ui/skeleton';
import { useOpenDriveProjects } from '@/hooks/queries/use-documents-query';
import { useProjects } from '@/hooks/queries/use-projects-query';
import { useFormatters } from '@/i18n/use-formatters';
import { sortDocuments } from '@/lib/documents-tree';
import { driveRoutes } from '@/lib/drive';
import { renderProjectIcon } from '@/lib/project-utils';
import { cn } from '@/lib/utils';
import type { Project } from '@/services/projects.service';
import { useDocumentsDisplayStore } from '@/store/documents-display-store';
import { CARD_CLASS, CARD_GRID, CARD_OPEN_CLASS } from './documents-grid';
import { ROW_CLASS, ROW_GRID, ROW_LABEL_CLASS } from './documents-row';
import { useTranslations } from 'use-intl';

/** The projects of the workspace; each one opens its private documents in place. */
export function DocumentsProjects({ workspaceId }: { workspaceId: string }) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');
   const { viewType, ordering, projectsOpen, setProjectsOpen } = useDocumentsDisplayStore();
   const projects = useProjects();
   const access = useOpenDriveProjects(workspaceId);
   const failed = [projects, access].find((query) => query.isError);

   if (failed) {
      return (
         <div className="px-4 pt-2">
            <QueryErrorState
               compact
               subject={tCatalog('subject.projects')}
               error={failed.error}
               onRetry={() => failed.refetch()}
            />
         </div>
      );
   }
   if (!projects.data || !access.data) return <Skeleton className="mx-6 my-3 h-6" />;
   if (projects.data.length === 0) return null;

   const open = new Set(access.data.projectIds);
   const Entry = viewType === 'list' ? ProjectRow : ProjectCard;
   const entries = sortDocuments(
      projects.data.map((project) => ({
         ...project,
         createdAt: project.createdAt ?? '',
         updatedAt: project.updatedAt ?? '',
      })),
      ordering,
      false
   ).map((project) => (
      <Entry
         key={project.id}
         project={project}
         href={driveRoutes({ workspaceId, projectId: project.id }, 'workspace').root}
         locked={!open.has(project.id)}
      />
   ));

   return (
      <Collapsible open={projectsOpen} onOpenChange={setProjectsOpen} asChild>
         <section aria-label={t('projects')}>
            <h2 className="px-4 pt-3">
               <CollapsibleTrigger asChild>
                  <Button
                     size="xxs"
                     variant="ghost"
                     className="group text-xs text-muted-foreground"
                  >
                     <ChevronRight className="size-3.5 transition-transform group-data-[state=open]:rotate-90" />
                     {t('projects')}
                     <span className="font-normal">{entries.length}</span>
                  </Button>
               </CollapsibleTrigger>
            </h2>
            <CollapsibleContent>
               <ul className={viewType === 'list' ? undefined : cn(CARD_GRID, 'px-6 pt-2')}>
                  {entries}
               </ul>
            </CollapsibleContent>
         </section>
      </Collapsible>
   );
}

interface ProjectEntryProps {
   project: Project;
   href: string;
   locked: boolean;
}

function useDay() {
   const { formatDate } = useFormatters();
   return (value?: string) => (value ? formatDate(parseISO(value), 'MMM d, yyyy') : '');
}

function LockedMark() {
   const t = useTranslations('workspace');
   return (
      <span title={t('privateToTheProject')} className="shrink-0 text-muted-foreground">
         <Lock className="size-3" aria-hidden />
         <span className="sr-only">{t('privateToTheProject')}</span>
      </span>
   );
}

function LeadAvatar({ lead }: { lead: Project['lead'] }) {
   if (!lead) return null;
   return (
      <Avatar className="size-5" title={lead.name}>
         <AvatarImage src={lead.avatarUrl} alt={lead.name} />
         <AvatarFallback>{lead.name[0]}</AvatarFallback>
      </Avatar>
   );
}

function ProjectRow({ project, href, locked }: ProjectEntryProps) {
   const day = useDay();
   return (
      <li className={cn(ROW_GRID, ROW_CLASS)}>
         <Link href={href} className={ROW_LABEL_CLASS}>
            {renderProjectIcon(project.icon, 'size-4 shrink-0 text-muted-foreground')}
            <span className={cn('truncate font-medium', locked && 'text-muted-foreground')}>
               {project.name}
            </span>
            {locked && <LockedMark />}
         </Link>
         <span className="hidden md:block text-xs text-muted-foreground">
            {day(project.createdAt)}
         </span>
         <span className="hidden md:block text-xs text-muted-foreground">
            {day(project.updatedAt)}
         </span>
         <span className="hidden md:block">
            <LeadAvatar lead={project.lead} />
         </span>
      </li>
   );
}

function ProjectCard({ project, href, locked }: ProjectEntryProps) {
   const day = useDay();
   return (
      <li className={CARD_CLASS}>
         {renderProjectIcon(project.icon, 'size-7 text-muted-foreground')}
         <div className="flex min-w-0 items-center gap-1.5" title={project.name}>
            <Link href={href} className={cn(CARD_OPEN_CLASS, locked && 'text-muted-foreground')}>
               {project.name}
            </Link>
            {locked && <LockedMark />}
         </div>
         <div className="flex h-5 items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate">{day(project.updatedAt)}</span>
            <LeadAvatar lead={project.lead} />
         </div>
      </li>
   );
}
