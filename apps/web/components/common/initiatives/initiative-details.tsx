'use client';

import ProjectsTimeline from '@/components/common/projects/projects-timeline';
import { ProjectGroup } from '@/components/common/projects/projects';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
   countCompletedProjects,
   getInitiativeProjects,
   getRollupInitiativeProjects,
   indexProjects,
} from '@/lib/initiative-utils';
import { Initiative } from '@/services/initiatives.service';
import type { Project } from '@/services/projects.service';
import { useProjects } from '@/hooks/queries/use-projects-query';
import { useIsWorkspaceAdmin } from '@/hooks/queries/use-workspaces-query';
import {
   useDeleteInitiativeUpdate,
   useAddInitiativeUpdateReaction,
   useRemoveInitiativeUpdateReaction,
   usePostInitiativeUpdate,
   useUpdateInitiativeUpdate,
} from '@/hooks/queries/use-initiatives-query';
import { Textarea } from '@/components/ui/textarea';
import { renderProjectIcon } from '@/lib/project-utils';
import { renderPriorityIcon } from '@/lib/priority-utils';
import { useAuthStore } from '@/store/auth-store';
import {
   CalendarRange,
   ChevronDown,
   Ellipsis,
   FilePenLine,
   FileText,
   Tag,
   UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';
import { useTranslations } from 'use-intl';
import { AddProjectToInitiativePopover } from './add-project-to-initiative-popover';
import { EditInitiativeDialog } from './edit-initiative-dialog';
import { InitiativeProgressPanel } from './initiative-progress-panel';
import { InitiativeHierarchySection } from './initiative-hierarchy-section';
import { InitiativeStatusIcon } from './initiative-status-icon';
import QueryErrorState from '@/components/common/query-error-state';
import { parseISO } from 'date-fns';

const TABS = ['overview', 'activity', 'projects'] as const;
const UPDATE_REACTIONS = ['👍', '❤️', '🚀'];

/* ------------------------------ projects table ---------------------------- */

const GROUP_ORDER: {
   key: string;
   labelKey: MessageKey<'projects'>;
   match: (project: Project) => boolean;
}[] = [
   { key: 'in-progress', labelKey: 'inProgress', match: (p) => p.status.category === 'started' },
   { key: 'planned', labelKey: 'planned', match: (p) => p.status.category === 'unstarted' },
   {
      key: 'backlog',
      labelKey: 'backlog',
      match: (p) => p.status.category === 'backlog' || p.status.category === 'triage',
   },
   { key: 'completed', labelKey: 'completed', match: (p) => p.status.category === 'completed' },
];

function ProjectsSection({ initiative }: { initiative: Initiative }) {
   const { formatDate } = useFormatters();
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const { data: liveProjects = [] } = useProjects();
   const projectIndex = useMemo(() => indexProjects(liveProjects), [liveProjects]);
   const [showDescendantProjects, setShowDescendantProjects] = useState(true);
   const directProjects = getInitiativeProjects(initiative, liveProjects, projectIndex);
   const projects = showDescendantProjects
      ? getRollupInitiativeProjects(initiative, liveProjects, projectIndex)
      : directProjects;
   const groups = GROUP_ORDER.map((group) => ({
      ...group,
      projects: projects.filter(group.match),
   })).filter((group) => group.projects.length > 0);

   return (
      <section className="flex flex-col gap-2">
         <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium">{tCommon('projects')}</h2>
            <div className="flex items-center gap-2">
               <div className="flex items-center rounded-md border p-0.5">
                  <Button
                     size="xs"
                     variant={showDescendantProjects ? 'secondary' : 'ghost'}
                     onClick={() => setShowDescendantProjects(true)}
                  >
                     {t('allProjectsRollupProjectCount', {
                        rollupProjectCount: initiative.rollupProjectCount,
                     })}
                  </Button>
                  <Button
                     size="xs"
                     variant={!showDescendantProjects ? 'secondary' : 'ghost'}
                     onClick={() => setShowDescendantProjects(false)}
                  >
                     {t('directProjectCount', { projectCount: initiative.projectCount })}
                  </Button>
               </div>
               <AddProjectToInitiativePopover
                  initiativeId={initiative.id}
                  linkedProjectIds={initiative.projectIds}
               />
            </div>
         </div>
         <div className="flex items-center gap-2 py-1.5 text-xs text-muted-foreground border-b">
            <span className="flex-1">{tCommon('name')}</span>
            <span className="hidden sm:block w-16 shrink-0">{tCommon('health')}</span>
            <span className="hidden sm:block w-16 shrink-0">{tCommon('priority')}</span>
            <span className="hidden md:block w-12 shrink-0">{t('leadColumn')}</span>
            <span className="hidden md:block w-24 shrink-0">{t('targetDate')}</span>
            <span className="w-16 shrink-0">{tCommon('status')}</span>
         </div>
         {groups.map((group) => (
            <div key={group.key} className="flex flex-col">
               <div className="flex items-center gap-2 py-1.5 text-xs text-muted-foreground">
                  <ChevronDown className="size-3" />
                  {t(group.labelKey)}
                  <span className="flex-1 border-b border-border/60" />
               </div>
               {group.projects.map((project) => (
                  <Link
                     key={project.id}
                     href={`/${orgId}/project/${project.id}/overview`}
                     className="flex items-center gap-2 py-2 text-sm hover:bg-sidebar/50 rounded-md px-1 -mx-1 transition-colors"
                  >
                     {renderProjectIcon(project.icon, 'size-4 text-muted-foreground shrink-0')}
                     <span className="flex-1 truncate font-medium">{project.name}</span>
                     <span className="hidden sm:block w-16 shrink-0">
                        <span
                           className="size-2.5 rounded-full inline-block"
                           style={{ backgroundColor: project.health.color }}
                        />
                     </span>
                     <span className="hidden sm:block w-16 shrink-0">
                        {renderPriorityIcon(project.priority?.id, 'size-4 text-muted-foreground')}
                     </span>
                     <span className="hidden md:block w-12 shrink-0">
                        {project.lead ? (
                           <Avatar className="size-5">
                              <AvatarImage src={project.lead.avatarUrl} alt={project.lead.name} />
                              <AvatarFallback className="text-[9px]">
                                 {project.lead.name[0]}
                              </AvatarFallback>
                           </Avatar>
                        ) : (
                           <span className="text-xs text-muted-foreground">—</span>
                        )}
                     </span>
                     <span className="hidden md:flex items-center gap-1 w-24 shrink-0 text-xs text-muted-foreground">
                        {project.targetDate ? (
                           <>
                              <CalendarRange className="size-3.5" />
                              {formatDate(parseISO(project.targetDate), 'MMM d')}
                           </>
                        ) : (
                           '—'
                        )}
                     </span>
                     {!initiative.projectIds.includes(project.id) && (
                        <span className="hidden sm:inline-flex rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                           {t('subInitiative')}
                        </span>
                     )}
                     <span className="w-16 shrink-0 text-xs text-muted-foreground">
                        {project.percentComplete}%
                     </span>
                  </Link>
               ))}
            </div>
         ))}
         {projects.length === 0 && (
            <p className="py-4 text-sm text-muted-foreground">
               {showDescendantProjects
                  ? t('noProjectsAreLinkedTo')
                  : t('noProjectsAreLinkedDirectly')}
            </p>
         )}
      </section>
   );
}

/* ------------------------------- overview tab ----------------------------- */

function PropertyRow({ label, children }: { label: string; children: React.ReactNode }) {
   return (
      <div className="flex items-center gap-2 text-sm">
         <span className="w-24 text-muted-foreground text-xs shrink-0">{label}</span>
         {children}
      </div>
   );
}

function Overview({ initiative }: { initiative: Initiative }) {
   const tCatalog = useTranslations('catalog');
   const { priorityLabel } = useCatalogLabels();
   const { formatNumericDate } = useFormatters();
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const { data: liveProjects = [] } = useProjects();
   const projectIndex = useMemo(() => indexProjects(liveProjects), [liveProjects]);
   const postUpdate = usePostInitiativeUpdate();
   const updateInitiativeUpdate = useUpdateInitiativeUpdate();
   const deleteInitiativeUpdate = useDeleteInitiativeUpdate();
   const addUpdateReaction = useAddInitiativeUpdateReaction();
   const removeUpdateReaction = useRemoveInitiativeUpdateReaction();
   const currentUser = useAuthStore((state) => state.user);
   const isWorkspaceAdmin = useIsWorkspaceAdmin();
   const [isUpdateEditorOpen, setIsUpdateEditorOpen] = useState(false);
   const [isEditOpen, setIsEditOpen] = useState(false);
   const [updateText, setUpdateText] = useState('');
   const [editingUpdateId, setEditingUpdateId] = useState<string | null>(null);
   const [editingUpdateText, setEditingUpdateText] = useState('');
   const [editingUpdateHealth, setEditingUpdateHealth] = useState<
      'no-update' | 'on-track' | 'at-risk' | 'off-track'
   >('on-track');
   const [updateHealth, setUpdateHealth] = useState<
      'no-update' | 'on-track' | 'at-risk' | 'off-track'
   >('on-track');
   const completed = countCompletedProjects(initiative, liveProjects, projectIndex);
   const total = initiative.rollupProjectCount;

   const submitUpdate = async () => {
      const text = updateText.trim();
      if (!text) return;
      await postUpdate.mutateAsync({
         id: initiative.id,
         payload: {
            health: updateHealth,
            blocks: [{ type: 'paragraph', text }],
         },
      });
      setUpdateText('');
      setIsUpdateEditorOpen(false);
   };

   const beginEditUpdate = (update: Initiative['updates'][number]) => {
      setEditingUpdateId(update.id);
      setEditingUpdateHealth(update.health);
      setEditingUpdateText(
         update.blocks
            .filter((block): block is { text: string } =>
               Boolean(block && typeof block === 'object' && 'text' in block)
            )
            .map((block) => block.text)
            .join('\n\n')
      );
   };

   const saveEditedUpdate = async (updateId: string) => {
      const text = editingUpdateText.trim();
      if (!text) return;
      await updateInitiativeUpdate.mutateAsync({
         initiativeId: initiative.id,
         updateId,
         payload: {
            health: editingUpdateHealth,
            blocks: [{ type: 'paragraph', text }],
         },
      });
      setEditingUpdateId(null);
   };

   const toggleUpdateReaction = async (update: Initiative['updates'][number], emoji: string) => {
      if (!currentUser?.id) return;
      const reaction = update.reactions?.find((entry) => entry.emoji === emoji);
      if (reaction?.userIds?.includes(currentUser.id)) {
         await removeUpdateReaction.mutateAsync({
            initiativeId: initiative.id,
            updateId: update.id,
            emoji,
         });
      } else {
         await addUpdateReaction.mutateAsync({
            initiativeId: initiative.id,
            updateId: update.id,
            payload: { emoji },
         });
      }
   };

   return (
      <div className="w-full h-full flex overflow-hidden">
         <div className="flex-1 min-w-0 overflow-y-auto">
            <div className="max-w-3xl mx-auto px-8 py-10 flex flex-col gap-6">
               <span className="inline-flex size-10 items-center justify-center rounded-md bg-muted/50 text-2xl">
                  {initiative.icon}
               </span>
               <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                     <h1 className="text-2xl font-semibold">{initiative.name}</h1>
                     <Button size="sm" variant="outline" onClick={() => setIsEditOpen(true)}>
                        {tCommon('editInitiative')}
                     </Button>
                  </div>
                  <p className="text-sm text-muted-foreground">
                     {initiative.description ?? t('addAShortSummary')}
                  </p>
               </div>

               <div className="flex items-center gap-3 flex-wrap text-sm">
                  <span className="text-muted-foreground text-xs w-24">
                     {tCommon('properties')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                     <InitiativeStatusIcon status={initiative.status} />
                     {tCatalog(`initiativeStatus.${initiative.status}`)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                     {renderPriorityIcon(initiative.priority?.id, 'size-4')}
                     {priorityLabel(initiative.priority)}
                  </span>
                  {initiative.owner ? (
                     <span className="inline-flex items-center gap-1.5">
                        <Avatar className="size-4">
                           <AvatarImage
                              src={initiative.owner.avatarUrl}
                              alt={initiative.owner.name}
                           />
                           <AvatarFallback className="text-[8px]">
                              {initiative.owner.name[0]}
                           </AvatarFallback>
                        </Avatar>
                        {initiative.owner.name}
                     </span>
                  ) : (
                     <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <UserRound className="size-4" /> {tCommon('owner')}
                     </span>
                  )}
                  {initiative.target && (
                     <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <CalendarRange className="size-4" />
                        {initiative.target}
                     </span>
                  )}
               </div>

               <div className="flex items-center gap-3 text-sm">
                  <span className="text-muted-foreground text-xs w-24">{tCommon('resources')}</span>
                  {initiative.resources?.length ? (
                     <div className="flex flex-wrap gap-2">
                        {initiative.resources.map((resource) => (
                           <a
                              key={`${resource.label}-${resource.url}`}
                              href={resource.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-primary hover:underline"
                           >
                              {resource.label}
                           </a>
                        ))}
                     </div>
                  ) : (
                     <span className="text-muted-foreground">{t('noResources')}</span>
                  )}
               </div>

               <InitiativeHierarchySection initiative={initiative} />

               {isUpdateEditorOpen ? (
                  <div className="rounded-lg border p-3 space-y-3">
                     <Textarea
                        autoFocus
                        value={updateText}
                        onChange={(event) => setUpdateText(event.target.value)}
                        placeholder={t('shareAnInitiativeUpdate')}
                     />
                     <div className="flex items-center justify-between gap-2">
                        <select
                           value={updateHealth}
                           onChange={(event) =>
                              setUpdateHealth(event.target.value as typeof updateHealth)
                           }
                           className="h-8 rounded-md border bg-background px-2 text-xs"
                        >
                           <option value="on-track">{t('onTrack')}</option>
                           <option value="at-risk">{t('atRisk')}</option>
                           <option value="off-track">{t('offTrack')}</option>
                           <option value="no-update">{t('noUpdate')}</option>
                        </select>
                        <div className="flex gap-2">
                           <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setIsUpdateEditorOpen(false)}
                           >
                              {tCommon('cancel')}
                           </Button>
                           <Button
                              size="sm"
                              disabled={postUpdate.isPending || !updateText.trim()}
                              onClick={submitUpdate}
                           >
                              {postUpdate.isPending ? t('posting') : t('postUpdate')}
                           </Button>
                        </div>
                     </div>
                  </div>
               ) : (
                  <button
                     onClick={() => setIsUpdateEditorOpen(true)}
                     className="flex items-center justify-center gap-2 rounded-lg border py-4 text-sm text-muted-foreground hover:bg-accent/40 transition-colors"
                  >
                     <FilePenLine className="size-4" />
                     {t('writeInitiativeUpdate')}
                  </button>
               )}

               {initiative.updates?.length ? (
                  <div className="space-y-2">
                     <h2 className="text-sm font-medium">{t('recentUpdates')}</h2>
                     {initiative.updates.slice(0, 3).map((update) => (
                        <div key={update.id} className="rounded-lg border p-3 text-sm">
                           <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>
                                 {update.author?.name ?? t('member')} ·{' '}
                                 {tCatalog(`updateHealth.${update.health}`)}
                              </span>
                              <div className="flex items-center gap-2">
                                 <span>{formatNumericDate(new Date(update.createdAt))}</span>
                                 {(isWorkspaceAdmin ||
                                    currentUser?.id === (update.authorId ?? update.author?.id)) && (
                                    <DropdownMenu>
                                       <DropdownMenuTrigger asChild>
                                          <Button
                                             variant="ghost"
                                             size="icon"
                                             className="size-7"
                                             aria-label={t('initiativeUpdateActions')}
                                          >
                                             <Ellipsis className="size-3.5" />
                                          </Button>
                                       </DropdownMenuTrigger>
                                       <DropdownMenuContent align="end">
                                          <DropdownMenuItem onClick={() => beginEditUpdate(update)}>
                                             {t('editUpdate')}
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                             className="text-destructive"
                                             onClick={() => {
                                                if (
                                                   window.confirm(t('deleteThisInitiativeUpdate'))
                                                ) {
                                                   deleteInitiativeUpdate.mutate({
                                                      initiativeId: initiative.id,
                                                      updateId: update.id,
                                                   });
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
                           {editingUpdateId === update.id ? (
                              <div className="mt-3 space-y-2">
                                 <Textarea
                                    autoFocus
                                    value={editingUpdateText}
                                    onChange={(event) => setEditingUpdateText(event.target.value)}
                                 />
                                 <div className="flex items-center justify-between gap-2">
                                    <select
                                       value={editingUpdateHealth}
                                       onChange={(event) =>
                                          setEditingUpdateHealth(
                                             event.target.value as typeof editingUpdateHealth
                                          )
                                       }
                                       className="h-8 rounded-md border bg-background px-2 text-xs"
                                    >
                                       <option value="on-track">{t('onTrack')}</option>
                                       <option value="at-risk">{t('atRisk')}</option>
                                       <option value="off-track">{t('offTrack')}</option>
                                       <option value="no-update">{t('noUpdate')}</option>
                                    </select>
                                    <div className="flex gap-2">
                                       <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => setEditingUpdateId(null)}
                                       >
                                          {tCommon('cancel')}
                                       </Button>
                                       <Button
                                          size="sm"
                                          disabled={
                                             updateInitiativeUpdate.isPending ||
                                             !editingUpdateText.trim()
                                          }
                                          onClick={() => saveEditedUpdate(update.id)}
                                       >
                                          {updateInitiativeUpdate.isPending
                                             ? tCommon('saving')
                                             : tCommon('save')}
                                       </Button>
                                    </div>
                                 </div>
                              </div>
                           ) : (
                              <p className="mt-2 whitespace-pre-wrap text-muted-foreground">
                                 {update.blocks
                                    .filter((block): block is { text: string } =>
                                       Boolean(
                                          block && typeof block === 'object' && 'text' in block
                                       )
                                    )
                                    .map((block) => block.text)
                                    .join('\n')}
                              </p>
                           )}
                           <div className="mt-3 flex items-center gap-1.5">
                              {UPDATE_REACTIONS.map((emoji) => {
                                 const reaction = update.reactions?.find(
                                    (entry) => entry.emoji === emoji
                                 );
                                 const reacted = Boolean(
                                    currentUser?.id && reaction?.userIds?.includes(currentUser.id)
                                 );
                                 return (
                                    <button
                                       key={emoji}
                                       type="button"
                                       onClick={() => toggleUpdateReaction(update, emoji)}
                                       disabled={
                                          addUpdateReaction.isPending ||
                                          removeUpdateReaction.isPending ||
                                          !currentUser?.id
                                       }
                                       className={`rounded-full border px-2 py-0.5 text-xs transition-colors ${reacted ? 'border-primary bg-primary/10' : 'hover:bg-accent'}`}
                                       aria-label={
                                          reacted
                                             ? t('removeReaction', { emoji })
                                             : t('addReaction', { emoji })
                                       }
                                    >
                                       {emoji} {reaction?.count ? reaction.count : ''}
                                    </button>
                                 );
                              })}
                           </div>
                        </div>
                     ))}
                  </div>
               ) : null}

               <div className="flex flex-col gap-2">
                  <h2 className="text-sm font-medium">{tCommon('description')}</h2>
                  <p className="text-sm text-muted-foreground">
                     {initiative.description ?? t('addDescription')}
                  </p>
               </div>

               <ProjectsSection initiative={initiative} />
               <EditInitiativeDialog
                  initiative={initiative}
                  open={isEditOpen}
                  onOpenChange={setIsEditOpen}
               />
            </div>
         </div>

         <aside className="hidden lg:flex flex-col w-80 shrink-0 border-l h-full overflow-y-auto p-5 gap-6 bg-container">
            <div className="flex flex-col gap-3">
               <span className="text-sm font-medium">{tCommon('properties')}</span>
               <PropertyRow label={tCommon('status')}>
                  <span className="inline-flex items-center gap-1.5">
                     <InitiativeStatusIcon status={initiative.status} />
                     {tCatalog(`initiativeStatus.${initiative.status}`)}
                  </span>
               </PropertyRow>
               <PropertyRow label={tCommon('priority')}>
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                     {renderPriorityIcon(initiative.priority?.id, 'size-4')}
                     {priorityLabel(initiative.priority)}
                  </span>
               </PropertyRow>
               <PropertyRow label={tCommon('owner')}>
                  {initiative.owner ? (
                     <span className="inline-flex items-center gap-1.5">
                        <Avatar className="size-4">
                           <AvatarImage
                              src={initiative.owner.avatarUrl}
                              alt={initiative.owner.name}
                           />
                           <AvatarFallback className="text-[8px]">
                              {initiative.owner.name[0]}
                           </AvatarFallback>
                        </Avatar>
                        {initiative.owner.name}
                     </span>
                  ) : (
                     <span className="text-muted-foreground inline-flex items-center gap-1.5">
                        <UserRound className="size-4" /> {t('addOwner')}
                     </span>
                  )}
               </PropertyRow>
               <PropertyRow label={t('targetDate')}>
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                     <CalendarRange className="size-4" />
                     {initiative.target ?? t('addTargetDate')}
                  </span>
               </PropertyRow>
               <PropertyRow label={tCommon('labels')}>
                  {initiative.labels?.length ? (
                     <div className="flex flex-wrap gap-1.5">
                        {initiative.labels.map((label) => (
                           <span
                              key={label.id}
                              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
                           >
                              <span
                                 className="size-2 rounded-full"
                                 style={{ backgroundColor: label.color }}
                              />
                              {label.name}
                           </span>
                        ))}
                     </div>
                  ) : (
                     <span className="text-muted-foreground inline-flex items-center gap-1.5">
                        <Tag className="size-4" /> {t('noLabels')}
                     </span>
                  )}
               </PropertyRow>
               <PropertyRow label={tCommon('projects')}>
                  <span className="text-muted-foreground text-xs">
                     {t('completedTotalCompleted', { completed, total })}
                  </span>
               </PropertyRow>
            </div>

            <InitiativeProgressPanel initiative={initiative} />

            <div className="flex flex-col gap-3">
               <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{tCommon('activity')}</span>
                  <Link
                     href={`/${orgId}/initiative/${initiative.id}?tab=activity`}
                     className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                     {t('seeAll')}
                  </Link>
               </div>
               <div className="flex flex-col gap-2 text-xs text-muted-foreground">
                  {initiative.activity?.slice(0, 3).map((event) => (
                     <span key={event.id} className="flex items-start gap-2">
                        <FileText className="size-3.5 mt-px shrink-0" />
                        {t('actorEventThisInitiative', {
                           actor: event.actor?.name ?? tCommon('unknownMember'),
                           event: event.event,
                        })}{' '}
                        · {formatNumericDate(new Date(event.createdAt))}
                     </span>
                  ))}
                  {!initiative.activity?.length && <span>{tCommon('noActivityYet')}</span>}
               </div>
            </div>
         </aside>
      </div>
   );
}

/* ------------------------------- activity tab ----------------------------- */

function Activity({ initiative }: { initiative: Initiative }) {
   const t = useTranslations('projects');
   const { formatNumericDate } = useFormatters();
   const tCommon = useTranslations('common');

   return (
      <div className="max-w-2xl mx-auto px-8 py-10 flex flex-col gap-4 w-full">
         <h2 className="text-lg font-medium">{tCommon('activity')}</h2>
         <div className="flex flex-col">
            {initiative.activity?.length ? (
               initiative.activity.map((event) => (
                  <div
                     key={event.id}
                     className="flex items-center gap-3 py-3 border-b border-border/50 text-sm"
                  >
                     <FileText className="size-4 text-muted-foreground shrink-0" />
                     <span className="flex-1">
                        {t('actorEventThisInitiative', {
                           actor: event.actor?.name ?? tCommon('unknownMember'),
                           event: event.event,
                        })}
                     </span>
                     <span className="text-xs text-muted-foreground">
                        {formatNumericDate(new Date(event.createdAt))}
                     </span>
                  </div>
               ))
            ) : (
               <p className="py-4 text-sm text-muted-foreground">{tCommon('noActivityYet')}</p>
            )}
         </div>
      </div>
   );
}

import { useInitiative } from '@/hooks/queries/use-initiatives-query';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';
import { useFormatters } from '@/i18n/use-formatters';
import type { MessageKey } from '@/i18n/types';

function InitiativeSkeleton() {
   return (
      <div className="max-w-4xl mx-auto px-8 py-10 space-y-6 animate-in fade-in-50 duration-200">
         <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-md" />
            <div className="space-y-2 flex-1">
               <Skeleton className="h-7 w-2/3" />
               <Skeleton className="h-4 w-1/3" />
            </div>
         </div>
         <div className="space-y-3 pt-4">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-3/4" />
         </div>
         <div className="grid grid-cols-3 gap-4 pt-6">
            <Skeleton className="h-20 rounded-lg" />
            <Skeleton className="h-20 rounded-lg" />
            <Skeleton className="h-20 rounded-lg" />
         </div>
      </div>
   );
}

/* ---------------------------------- export -------------------------------- */

/** Initiative detail page: Overview / Activity / Projects tabs. */
export default function InitiativeDetails({ initiativeId }: { initiativeId: string }) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('projects');

   const [tab] = useQueryState('tab', parseAsStringLiteral(TABS).withDefault('overview'));
   const {
      data: fetchedInitiative,
      isLoading,
      isError: isInitiativeError,
      error: initiativeError,
      refetch: refetchInitiative,
   } = useInitiative(initiativeId);
   const {
      data: liveProjects = [],
      isError: isProjectsError,
      error: projectsError,
      refetch: refetchProjects,
   } = useProjects();
   const { orgId } = useParams<{ orgId: string }>();

   const initiative = useMemo(() => fetchedInitiative, [fetchedInitiative]);

   const timelineGroups = useMemo<ProjectGroup[]>(() => {
      if (!initiative) return [];
      return [
         {
            id: initiative.id,
            name: initiative.name,
            icon: initiative.icon,
            projects: getInitiativeProjects(initiative, liveProjects),
         },
      ];
   }, [initiative, liveProjects]);

   if (isLoading) {
      return <InitiativeSkeleton />;
   }

   if (isInitiativeError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.initiative')}
            error={initiativeError}
            onRetry={refetchInitiative}
         />
      );
   }

   if (isProjectsError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.initiativeProjects')}
            error={projectsError}
            onRetry={refetchProjects}
         />
      );
   }

   if (!initiative) {
      return (
         <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground animate-in fade-in-50 duration-200">
            <p className="text-base font-medium text-foreground">{t('initiativeNotFound')}</p>
            <p className="text-xs text-muted-foreground">{t('thisInitiativeDoesNotExist')}</p>
            <Link
               href={`/${orgId ?? ''}/initiatives`}
               className="mt-2 text-xs px-3 py-1.5 rounded-md border border-border/80 bg-accent hover:bg-accent/80 transition-colors font-medium text-foreground"
            >
               {t('backToInitiatives')}
            </Link>
         </div>
      );
   }

   if (tab === 'activity') return <Activity initiative={initiative} />;
   if (tab === 'projects') return <ProjectsTimeline groups={timelineGroups} />;
   return <Overview initiative={initiative} />;
}
