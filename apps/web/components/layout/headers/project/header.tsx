'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import { useIsCostsHidden } from '@/hooks/queries/use-costs-query';
import { useProject, useDeleteProject } from '@/hooks/queries/use-projects-query';
import { useViews, useDeleteView, CustomView } from '@/hooks/queries/use-views-query';
import { useRightPanelStore } from '@/store/right-panel-store';
import {
   BarChart3,
   ChevronRight,
   Layers,
   Link2,
   MoreHorizontal,
   PanelRight,
   Plus,
   Star,
   Trash2,
} from 'lucide-react';
import { renderProjectIcon } from '@/lib/project-utils';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AddViewDialog } from './add-view-dialog';
import { IssueFilterTrigger } from '@/components/common/issues/issue-filter-trigger';
import { DisplayOptions } from '@/components/layout/headers/display-options';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { toast } from 'sonner';
import { ProjectMembersPicker } from '@/components/common/projects/project-members-picker';
import QueryErrorState from '@/components/common/query-error-state';
import { LarkTaskImportDialog } from '@/components/common/projects/lark-task-import-dialog';
import { useTranslations } from 'use-intl';

const BASE_PROJECT_TABS = [
   { labelKey: 'overview', segment: 'overview' },
   { labelKey: 'activity', segment: 'activity' },
   { labelKey: 'issues', segment: 'issues' },
   { labelKey: 'documents', segment: 'documents' },
   { labelKey: 'architecture', segment: 'architecture' },
   { labelKey: 'costs', segment: 'costs' },
   { labelKey: 'uptime', segment: 'uptime' },
   { labelKey: 'settings', segment: 'settings' },
] as const;

function ProjectTabs({ projectId }: { projectId: string }) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('layout');

   const { orgId } = useParams<{ orgId: string }>();
   const pathname = usePathname();
   const searchParams = useSearchParams();
   const router = useRouter();
   const activeViewId = searchParams.get('view');
   const [isAddViewOpen, setIsAddViewOpen] = useState(false);

   const { data: views = [], error, refetch } = useViews({ projectId });
   const deleteViewMutation = useDeleteView();
   const costsHidden = useIsCostsHidden();

   if (error) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.projectViews')}
            error={error}
            onRetry={() => refetch()}
            compact
         />
      );
   }

   const isIssuesPath = pathname === `/${orgId}/project/${projectId}/issues`;

   // Only navigate here: the destination page (ProjectIssues) re-applies the
   // view's filters/layout/display settings itself once it reads `?view=`
   // off the URL. Calling the nuqs-backed filter setters from this handler
   // races router.push — nuqs flushes its own (stale) URL snapshot shortly
   // after, wiping the `view` param this push just set, regardless of call
   // order.
   const handleSelectCustomView = (view: CustomView) => {
      router.push(`/${orgId}/project/${projectId}/issues?view=${view.id}`);
   };

   const handleDeleteCustomView = async (e: React.MouseEvent, viewId: string) => {
      e.stopPropagation();
      try {
         await deleteViewMutation.mutateAsync(viewId);
         if (activeViewId === viewId) {
            router.push(`/${orgId}/project/${projectId}/issues`);
         }
      } catch (err) {
         console.error('Failed to delete view:', err);
      }
   };

   return (
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
         {/* Base tabs of every project */}
         {BASE_PROJECT_TABS.map((tab) => {
            if (tab.segment === 'costs' && costsHidden) return null;
            const href = `/${orgId}/project/${projectId}/${tab.segment}`;
            const isTabActive =
               tab.segment === 'issues'
                  ? isIssuesPath && !activeViewId
                  : pathname === href || pathname.startsWith(`${href}/`);

            return (
               <Link
                  key={tab.segment}
                  href={href}
                  aria-current={isTabActive ? 'page' : undefined}
                  className={cn(
                     'px-2.5 h-7 inline-flex items-center rounded-full border text-xs font-medium transition-colors shrink-0',
                     isTabActive
                        ? 'bg-foreground/10 text-foreground border-border'
                        : 'bg-foreground/5 border-transparent text-muted-foreground hover:text-foreground hover:bg-foreground/10'
                  )}
               >
                  {t(tab.labelKey)}
               </Link>
            );
         })}

         {/* Saved custom views for this project */}
         {views.map((view) => {
            const isViewActive = isIssuesPath && activeViewId === view.id;

            return (
               <div
                  key={view.id}
                  onClick={() => handleSelectCustomView(view)}
                  className={cn(
                     'group relative px-2.5 h-7 inline-flex items-center gap-1.5 rounded-full border text-xs font-medium transition-colors shrink-0 cursor-pointer',
                     isViewActive
                        ? 'bg-foreground/10 text-foreground border-border'
                        : 'bg-foreground/5 border-transparent text-muted-foreground hover:text-foreground hover:bg-foreground/10'
                  )}
               >
                  <span className="text-xs leading-none">{view.icon || '🧊'}</span>
                  <span>{view.name}</span>

                  {/* Context menu for delete/rename */}
                  <DropdownMenu>
                     <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <button
                           className="opacity-0 group-hover:opacity-100 hover:text-foreground text-muted-foreground p-0.5 rounded transition-opacity"
                           title={t('viewOptions')}
                        >
                           <MoreHorizontal className="size-3" />
                        </button>
                     </DropdownMenuTrigger>
                     <DropdownMenuContent align="end" className="w-36 text-xs p-1">
                        <DropdownMenuItem
                           onClick={(e) => handleDeleteCustomView(e, view.id)}
                           className="text-red-500 hover:text-red-600 focus:text-red-600 flex items-center gap-2 cursor-pointer"
                        >
                           <Trash2 className="size-3.5" />
                           {t('deleteView')}
                        </DropdownMenuItem>
                     </DropdownMenuContent>
                  </DropdownMenu>
               </div>
            );
         })}

         {/* Add View button matching Linear 1:1 (Image 1) */}
         <button
            onClick={() => setIsAddViewOpen(true)}
            title={t('addView')}
            className="px-2 h-7 inline-flex items-center justify-center rounded-full border border-transparent text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors cursor-pointer shrink-0"
         >
            <div className="relative flex items-center justify-center">
               <Layers className="size-3.5" />
               <Plus className="size-2.5 absolute -top-1 -right-1 stroke-[3]" />
            </div>
         </button>

         {/* Add View Dialog */}
         <AddViewDialog
            open={isAddViewOpen}
            onOpenChange={setIsAddViewOpen}
            projectId={projectId}
         />
      </div>
   );
}

function PanelToggles() {
   const t = useTranslations('layout');

   const { openPanel, togglePanel } = useRightPanelStore();

   return (
      <div className="flex items-center gap-1 shrink-0">
         <Button
            size="xs"
            variant={openPanel === 'insights' ? 'secondary' : 'ghost'}
            onClick={() => togglePanel('insights')}
            aria-label={t('toggleInsightsPanel')}
         >
            <BarChart3 className="size-4" />
         </Button>
         <Button
            size="xs"
            variant={openPanel === 'hidden' ? 'ghost' : 'secondary'}
            onClick={() => togglePanel('hidden')}
            aria-label={t('toggleSidePanel')}
         >
            <PanelRight className="size-4" />
         </Button>
      </div>
   );
}

export default function Header({ projectId }: { projectId: string }) {
   const t = useTranslations('layout');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const pathname = usePathname();
   const router = useRouter();
   const isIssuesPath = pathname === `/${orgId}/project/${projectId}/issues`;
   const { data: project } = useProject(projectId);
   const deleteProjectMutation = useDeleteProject();
   const [deleteOpen, setDeleteOpen] = useState(false);
   if (!project) return null;

   const handleCopyLink = () => {
      const url = `${window.location.origin}/${orgId}/project/${projectId}/overview`;
      navigator.clipboard.writeText(url);
      toast.success(t('linkCopiedToClipboard'));
   };

   const handleDelete = async () => {
      await deleteProjectMutation.mutateAsync(projectId);
      setDeleteOpen(false);
      router.push(`/${orgId}/projects`);
   };

   return (
      <>
         <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10">
            <div className="flex items-center gap-2 min-w-0">
               <SidebarTrigger className="" />
               <div className="flex items-center gap-1.5 text-sm min-w-0">
                  <Link
                     href={`/${orgId}/projects`}
                     className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                  >
                     {tCommon('projects')}
                  </Link>
                  <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                  <span className="inline-flex size-5 bg-muted/50 items-center justify-center rounded shrink-0">
                     {renderProjectIcon(project.icon, 'size-3.5')}
                  </span>
                  <span className="font-medium truncate">{project.name}</span>
                  <Button variant="ghost" size="icon" className="size-6 text-muted-foreground">
                     <Star className="size-3.5" />
                  </Button>
               </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
               <ProjectMembersPicker
                  projectId={project.id}
                  canManage={project.canManageMembers}
                  compact
               />
               <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-muted-foreground"
                  onClick={handleCopyLink}
               >
                  <Link2 className="size-4" />
               </Button>
               <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                     <Button variant="ghost" size="icon" className="size-7 text-muted-foreground">
                        <MoreHorizontal className="size-4" />
                     </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                     <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                        <Trash2 className="size-3.5" />
                        {t('deleteProject')}
                     </DropdownMenuItem>
                  </DropdownMenuContent>
               </DropdownMenu>
            </div>
         </div>

         <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>
                     {t('deleteProjectName', { name: project.name })}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                     {t('thisWillPermanentlyDeleteThis')}
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete}>{t('deleteProject')}</AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
         <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10">
            <ProjectTabs projectId={project.id} />
            <div className="flex items-center gap-1 shrink-0">
               {isIssuesPath && (
                  <>
                     <IssueFilterTrigger projectId={project.id} />
                     <DisplayOptions allowMilestoneGrouping />
                     <div className="h-4 w-px bg-border/60 mx-1" />
                  </>
               )}
               <LarkTaskImportDialog projectId={project.id} workspaceId={orgId} />
               <PanelToggles />
            </div>
         </div>
      </>
   );
}
