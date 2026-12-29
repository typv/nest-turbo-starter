'use client';

import { ContentBlocks } from '@/components/common/issues/details/content-blocks';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useIsWorkspaceAdmin } from '@/hooks/queries/use-workspaces-query';
import { cn } from '@/lib/utils';
import { projectUpdateHealthColor, type ProjectUpdateHealth } from '@/lib/project-health';
import type { ProjectUpdate } from '@/mock-data/project-details';
import { useAuthStore } from '@/store/auth-store';
import { parseISO } from 'date-fns';
import { Ellipsis } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ProjectSidePanel } from './project-side-panel';
import { FileAttachments } from '@/components/common/attachments/file-attachments';

interface ProjectActivityProps {
   projectId: string;
}

function HealthBadge({ health }: { health: ProjectUpdateHealth }) {
   const tCatalog = useTranslations('catalog');
   return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium rounded-full border px-2 py-0.5">
         <span
            className="size-2 rounded-full"
            style={{ backgroundColor: projectUpdateHealthColor[health] }}
         />
         {tCatalog(`health.${health}`)}
      </span>
   );
}

function UpdateCard({
   update,
   projectId,
   currentUserId,
}: {
   update: ProjectUpdate;
   projectId: string;
   currentUserId?: string;
}) {
   const { formatDate } = useFormatters();
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const updateMutation = useUpdateProjectUpdate();
   const deleteMutation = useDeleteProjectUpdate();
   const [editing, setEditing] = useState(false);
   const [text, setText] = useState('');
   const [health, setHealth] = useState<ProjectUpdateHealth>(update.health);
   const isWorkspaceAdmin = useIsWorkspaceAdmin();
   const canEdit =
      isWorkspaceAdmin ||
      Boolean(currentUserId && currentUserId === (update.authorId ?? update.author?.id));

   const startEditing = () => {
      setText(
         update.blocks
            .flatMap((block) =>
               typeof block === 'object' &&
               block !== null &&
               'text' in block &&
               typeof block.text === 'string'
                  ? [block.text]
                  : []
            )
            .join('\n\n')
      );
      setHealth(update.health);
      setEditing(true);
   };

   const save = async () => {
      const trimmed = text.trim();
      if (!trimmed) return;
      await updateMutation.mutateAsync({
         projectId,
         updateId: update.id,
         payload: {
            health,
            blocks: trimmed
               .split(/\n{2,}/)
               .map((paragraph) => ({ type: 'paragraph', text: paragraph.trim() }))
               .filter((block) => block.text),
         },
      });
      setEditing(false);
   };

   return (
      <div className="border rounded-lg p-4">
         <div className="flex items-center gap-2 text-sm">
            {update.author ? (
               <Avatar className="size-5">
                  <AvatarImage src={update.author.avatarUrl} alt={update.author.name} />
                  <AvatarFallback>{update.author.name[0]}</AvatarFallback>
               </Avatar>
            ) : (
               <span className="size-5 rounded-full bg-muted" aria-hidden="true" />
            )}
            <span className="font-medium">{update.author?.name ?? tCommon('unknownMember')}</span>
            <span className="text-xs text-muted-foreground">
               {formatDate(parseISO(update.date), 'MMM d')}
            </span>
            <div className="ml-auto flex items-center gap-2">
               <HealthBadge health={editing ? health : update.health} />
               {canEdit && (
                  <DropdownMenu>
                     <DropdownMenuTrigger asChild>
                        <Button
                           variant="ghost"
                           size="icon"
                           className="size-7"
                           aria-label={t('projectUpdateActions')}
                        >
                           <Ellipsis className="size-3.5" />
                        </Button>
                     </DropdownMenuTrigger>
                     <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={startEditing}>
                           {t('editUpdate')}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                           className="text-destructive"
                           onClick={() => {
                              if (window.confirm(t('deleteThisProjectUpdate'))) {
                                 deleteMutation.mutate({ projectId, updateId: update.id });
                              }
                           }}
                        >
                           {t('deleteUpdate')}
                        </DropdownMenuItem>
                     </DropdownMenuContent>
                  </DropdownMenu>
               )}
            </div>
         </div>
         {editing ? (
            <div className="mt-3 space-y-2">
               <Textarea autoFocus value={text} onChange={(event) => setText(event.target.value)} />
               <div className="flex items-center justify-between gap-2">
                  <select
                     value={health}
                     onChange={(event) => setHealth(event.target.value as ProjectUpdateHealth)}
                     className="h-8 rounded-md border bg-background px-2 text-xs"
                  >
                     <option value="on-track">{t('onTrack')}</option>
                     <option value="at-risk">{t('atRisk')}</option>
                     <option value="off-track">{t('offTrack')}</option>
                  </select>
                  <div className="flex gap-2">
                     <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                        {tCommon('cancel')}
                     </Button>
                     <Button
                        size="sm"
                        disabled={updateMutation.isPending || !text.trim()}
                        onClick={save}
                     >
                        {updateMutation.isPending ? tCommon('saving') : tCommon('save')}
                     </Button>
                  </div>
               </div>
            </div>
         ) : (
            <div className="mt-2 text-sm leading-relaxed">
               <ContentBlocks blocks={update.blocks} />
            </div>
         )}
      </div>
   );
}

import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { useParams } from 'next/navigation';

function ProjectActivitySkeleton() {
   return (
      <div className="w-full h-full flex overflow-hidden animate-in fade-in-50 duration-200">
         <div className="flex-1 min-w-0 h-full overflow-y-auto">
            <div className="max-w-3xl mx-auto px-6 lg:px-10 py-8 space-y-6">
               <Skeleton className="h-32 w-full rounded-lg" />
               <div className="space-y-4 pt-4">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-28 w-full rounded-lg" />
                  <Skeleton className="h-28 w-full rounded-lg" />
               </div>
            </div>
         </div>
         <aside className="hidden lg:block w-80 shrink-0 border-l h-full p-5 space-y-4">
            <Skeleton className="h-6 w-32 mb-4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
         </aside>
      </div>
   );
}

import {
   useProject,
   useProjectDetail,
   useDeleteProjectUpdate,
   usePostProjectUpdate,
   useUpdateProjectUpdate,
} from '@/hooks/queries/use-projects-query';
import { useTranslations } from 'use-intl';
import { useIssues } from '@/hooks/queries/use-issues-query';
import QueryErrorState from '@/components/common/query-error-state';
import { useFormatters } from '@/i18n/use-formatters';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';

/** Project "Activity" tab: update composer + monthly timeline. */
export default function ProjectActivity({ projectId }: ProjectActivityProps) {
   const tCatalog = useTranslations('catalog');
   const { formatDate } = useFormatters();
   const { priorityLabel } = useCatalogLabels();
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const {
      data: project,
      isLoading,
      isError: isProjectError,
      error: projectError,
      refetch: refetchProject,
   } = useProject(projectId);
   const {
      data: detail,
      isLoading: detailLoading,
      isError: isDetailError,
      error: detailError,
      refetch: refetchDetail,
   } = useProjectDetail(projectId, Boolean(project));
   const { user: currentUser } = useAuthStore();
   const postUpdateMutation = usePostProjectUpdate();

   const {
      data: allIssues = [],
      isError: isIssuesError,
      error: issuesError,
      refetch: refetchIssues,
   } = useIssues();
   const issues = useMemo(
      () => allIssues.filter((issue) => issue.project?.id === project?.id),
      [allIssues, project?.id]
   );
   const [mode, setMode] = useState<'comment' | 'update'>('update');
   const [health, setHealth] = useState<ProjectUpdateHealth>('on-track');
   const [text, setText] = useState('');

   const updates = useMemo<ProjectUpdate[]>(() => detail?.updates ?? [], [detail?.updates]);
   const activities = useMemo(() => detail?.activity ?? [], [detail?.activity]);

   const updatesByMonth = useMemo(() => {
      const groups = new Map<string, ProjectUpdate[]>();
      for (const update of updates) {
         const month = formatDate(parseISO(update.date), 'MMMM');
         groups.set(month, [...(groups.get(month) ?? []), update]);
      }
      return [...groups.entries()];
   }, [formatDate, updates]);

   const completedPercent =
      issues.length > 0
         ? Math.round(
              (issues.filter((issue) => issue.status.category === 'completed').length /
                 issues.length) *
                 100
           )
         : 0;

   if (isProjectError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.project')}
            error={projectError}
            onRetry={refetchProject}
         />
      );
   }

   if (isDetailError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.projectActivity')}
            error={detailError}
            onRetry={refetchDetail}
         />
      );
   }

   if (isIssuesError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.projectIssues')}
            error={issuesError}
            onRetry={refetchIssues}
         />
      );
   }

   if (isLoading) {
      return <ProjectActivitySkeleton />;
   }

   if (!project) {
      return (
         <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground animate-in fade-in-50 duration-200">
            <p className="text-base font-medium text-foreground">{t('projectNotFound')}</p>
            <p className="text-xs text-muted-foreground">{t('thisProjectDoesNotExist')}</p>
            <Link
               href={`/${orgId ?? ''}/projects`}
               className="mt-2 text-xs px-3 py-1.5 rounded-md border border-border/80 bg-accent hover:bg-accent/80 transition-colors font-medium text-foreground"
            >
               {t('backToProjects')}
            </Link>
         </div>
      );
   }

   if (detailLoading || !detail) {
      return <ProjectActivitySkeleton />;
   }

   const handlePost = () => {
      if (text.trim() === '' || !currentUser) return;
      const blocks = text
         .split(/\n{2,}/)
         .filter((paragraph) => paragraph.trim() !== '')
         .map((paragraph) => ({ type: 'paragraph' as const, text: paragraph.trim() }));

      postUpdateMutation.mutate(
         { projectId: project.id, payload: { authorId: currentUser.id, health, blocks } },
         { onSuccess: () => setText('') }
      );
   };

   return (
      <div className="w-full h-full flex overflow-hidden">
         <div className="flex-1 min-w-0 h-full overflow-y-auto">
            <div className="max-w-3xl mx-auto px-6 lg:px-10 py-8">
               {/* Composer */}
               <div className="border rounded-lg p-4">
                  <div className="flex items-center gap-2">
                     <div className="flex items-center rounded-md border p-0.5 text-xs">
                        {(['comment', 'update'] as const).map((value) => (
                           <button
                              key={value}
                              type="button"
                              onClick={() => setMode(value)}
                              className={cn(
                                 'px-2 py-1 rounded-[5px] transition-colors',
                                 mode === value
                                    ? 'bg-accent text-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                              )}
                           >
                              {tCatalog(`composerMode.${value}`)}
                           </button>
                        ))}
                     </div>
                     {mode === 'update' && (
                        <DropdownMenu>
                           <DropdownMenuTrigger className="outline-none">
                              <HealthBadge health={health} />
                           </DropdownMenuTrigger>
                           <DropdownMenuContent align="start" className="w-40">
                              {(Object.keys(projectUpdateHealthColor) as ProjectUpdateHealth[]).map(
                                 (value) => (
                                    <DropdownMenuItem key={value} onClick={() => setHealth(value)}>
                                       <span
                                          className="size-2 rounded-full"
                                          style={{
                                             backgroundColor: projectUpdateHealthColor[value],
                                          }}
                                       />
                                       {tCatalog(`health.${value}`)}
                                    </DropdownMenuItem>
                                 )
                              )}
                           </DropdownMenuContent>
                        </DropdownMenu>
                     )}
                  </div>

                  <textarea
                     value={text}
                     onChange={(event) => setText(event.target.value)}
                     placeholder={mode === 'update' ? t('writeAProjectUpdate') : t('leaveAComment')}
                     className="mt-3 w-full min-h-24 resize-y bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                  />

                  {mode === 'update' && (
                     <div className="mt-1 border-l-2 pl-4 py-1 flex flex-col gap-1.5 text-xs text-muted-foreground">
                        <div className="flex gap-6">
                           <span className="w-20">{tCommon('priority')}</span>
                           <span>
                              {t('noPriority')}{' '}
                              <span className="text-foreground">
                                 {priorityLabel(project.priority)}
                              </span>
                           </span>
                        </div>
                        <div className="flex gap-6">
                           <span className="w-20">{tCommon('lead')}</span>
                           <span>
                              <span className="text-foreground">
                                 {project.lead?.name ?? tCommon('noLead')}
                              </span>{' '}
                              {t('assigned')}
                           </span>
                        </div>
                        <div className="flex gap-6">
                           <span className="w-20">{t('targetDate')}</span>
                           <span>
                              {t('setTo')}{' '}
                              <span className="text-foreground">
                                 {project.targetDate
                                    ? formatDate(parseISO(project.targetDate), 'MMM do')
                                    : '—'}
                              </span>
                           </span>
                        </div>
                        <div className="flex gap-6">
                           <span className="w-20">{tCommon('progress')}</span>
                           <span>
                              0% → <span className="text-foreground">{completedPercent}%</span>
                           </span>
                        </div>
                     </div>
                  )}

                  <div className="mt-3 flex items-center justify-between">
                     <div className="flex items-center gap-2">
                        <Button
                           size="xs"
                           onClick={handlePost}
                           disabled={text.trim() === '' || postUpdateMutation.isPending}
                        >
                           {mode === 'update' ? t('postUpdate') : t('postComment')}
                        </Button>
                     </div>
                  </div>
               </div>

               <FileAttachments target={{ projectId: project.id }} />

               {/* Persisted activity */}
               {activities.length > 0 && (
                  <div className="mt-8">
                     <h3 className="text-lg font-semibold mb-3">{tCommon('activity')}</h3>
                     <div className="flex flex-col gap-2">
                        {activities.map((activity) => (
                           <div
                              key={activity.id}
                              className="flex items-center gap-2 text-sm text-muted-foreground"
                           >
                              {activity.user ? (
                                 <Avatar className="size-5">
                                    <AvatarImage
                                       src={activity.user.avatarUrl}
                                       alt={activity.user.name}
                                    />
                                    <AvatarFallback>{activity.user.name[0]}</AvatarFallback>
                                 </Avatar>
                              ) : (
                                 <span
                                    className="size-5 rounded-full bg-muted"
                                    aria-hidden="true"
                                 />
                              )}
                              <span className="text-foreground">
                                 {activity.user?.name ?? tCommon('unknownMember')}
                              </span>
                              <span>{activity.text}</span>
                              <span className="ml-auto text-xs">
                                 {formatDate(parseISO(activity.date), 'MMM d')}
                              </span>
                           </div>
                        ))}
                     </div>
                  </div>
               )}

               {/* Timeline */}
               {updatesByMonth.length === 0 ? (
                  <p className="mt-10 text-sm text-muted-foreground text-center">
                     {t('noUpdatesYetPostThe')}
                  </p>
               ) : (
                  updatesByMonth.map(([month, monthUpdates]) => (
                     <div key={month} className="mt-8">
                        <h3 className="text-lg font-semibold mb-3 first-letter:uppercase">
                           {month}
                        </h3>
                        <div className="flex flex-col gap-3">
                           {monthUpdates.map((update) => (
                              <UpdateCard
                                 key={update.id}
                                 update={update}
                                 projectId={project.id}
                                 currentUserId={currentUser?.id}
                              />
                           ))}
                        </div>
                     </div>
                  ))
               )}
            </div>
         </div>

         <ProjectSidePanel project={project} detail={detail} issues={issues} />
      </div>
   );
}
