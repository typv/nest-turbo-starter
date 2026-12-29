'use client';

import * as React from 'react';
import { CyclePlayIcon } from '@/components/common/cycles/cycle-line';
import { Button } from '@/components/ui/button';
import { SidebarTrigger } from '@/components/ui/sidebar';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuSeparator,
   DropdownMenuSub,
   DropdownMenuSubContent,
   DropdownMenuSubTrigger,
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
import {
   useIssue,
   useIssues,
   useUpdateIssue,
   useDeleteIssue,
} from '@/hooks/queries/use-issues-query';
import { useTeams } from '@/hooks/queries/use-teams-query';
import { useCycles } from '@/hooks/queries/use-cycles-query';
import { addDays, nextFriday } from 'date-fns';
import {
   AlertCircle,
   ArrowRightLeft,
   Box,
   Calendar,
   ChevronDown,
   ChevronRight,
   ChevronUp,
   Clock,
   Copy,
   CopyPlus,
   ExternalLink,
   FileText,
   GitBranch,
   GitMerge,
   History,
   Link2,
   MinusCircle,
   MoreHorizontal,
   Plus,
   Repeat,
   ShieldAlert,
   Trash2,
} from 'lucide-react';
import { buildIssueCopyDraft } from '@/lib/issue-copy';
import { useCreateIssueStore } from '@/store/create-issue-store';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';
import { useFormatters } from '@/i18n/use-formatters';

/**
 * Issue page header: Linear-style breadcrumb, star/favorite toggle,
 * multi-level actions dropdown menu, and issue pagination.
 */
export default function HeaderNav() {
   const { formatDate } = useFormatters();
   const translate = useTranslations('layout');
   const translateCommon = useTranslations('common');

   const { orgId, issueId } = useParams<{ orgId: string; issueId: string }>();
   const router = useRouter();

   const { data: issue, isLoading: isIssueLoading } = useIssue(issueId);
   const openModal = useCreateIssueStore((state) => state.openModal);
   const { data: issues = [] } = useIssues();
   const { data: teams = [] } = useTeams();

   const team = teams.find((t) => t.id === issue?.teamId);

   const { data: cycles = [] } = useCycles(team?.id);
   const cycle = issue?.cycleId ? cycles.find((c) => c.id === issue.cycleId) : undefined;

   const updateIssueMutation = useUpdateIssue();
   const deleteIssueMutation = useDeleteIssue();

   const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);

   const index = issues.findIndex(
      (candidate) => candidate.identifier === issueId || candidate.id === issueId
   );
   const previousIssue = index > 0 ? issues[index - 1] : undefined;
   const nextIssue = index >= 0 && index < issues.length - 1 ? issues[index + 1] : undefined;

   const handleCopy = async (text: string, label: string) => {
      try {
         await navigator.clipboard.writeText(text);
         toast.success(translate('copiedLabel', { label }));
      } catch {
         toast.error(translate('failedToCopyToClipboard'));
      }
   };

   const issueUrl =
      typeof window !== 'undefined'
         ? window.location.href
         : `/${orgId ?? ''}/issue/${issue?.identifier || issueId}`;

   const branchName = issue
      ? `feature/${issue.identifier.toLowerCase()}-${issue.title
           .toLowerCase()
           .replace(/[^a-z0-9]+/g, '-')
           .replace(/(^-|-$)/g, '')
           .slice(0, 40)}`
      : '';

   const handleSetDueDate = async (date: Date) => {
      if (!issue) return;
      const isoDate = date.toISOString().split('T')[0];
      try {
         await updateIssueMutation.mutateAsync({
            identifier: issue.identifier,
            data: { dueDate: isoDate },
         });
         toast.success(translate('dueDateSetTo', { date: formatDate(date, 'MMM do, yyyy') }));
      } catch {
         // Handled in mutation
      }
   };

   const handleDelete = async () => {
      if (!issue) return;
      try {
         await deleteIssueMutation.mutateAsync(issue.identifier);
         setDeleteDialogOpen(false);
         if (team) router.push(`/${orgId ?? ''}/team/${team.id}/all`);
      } catch {
         // Handled in mutation onError
      }
   };

   const displayIdentifier = issue?.identifier || issueId;
   const displayTitle = issue?.title;

   const now = new Date();
   const tomorrow = addDays(now, 1);
   const endOfWeek = nextFriday(now);
   const inOneWeek = addDays(now, 7);

   return (
      <>
         <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10 gap-4">
            <div className="flex items-center gap-2 min-w-0">
               <SidebarTrigger />

               {/* Team Link */}
               <Link
                  href={team ? `/${orgId ?? ''}/team/${team.id}/overview` : '#'}
                  className="flex items-center gap-1.5 shrink-0 hover:opacity-80 transition-opacity"
               >
                  <div className="inline-flex size-5 bg-muted/50 items-center justify-center rounded shrink-0 text-xs">
                     {team?.icon}
                  </div>
                  <span className="text-sm font-medium hidden md:inline">
                     {team?.name || translate('teamUnavailable')}
                  </span>
               </Link>

               {/* Cycle (if assigned) */}
               {cycle && (
                  <>
                     <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                     <Link
                        href={team ? `/${orgId ?? ''}/team/${team.id}/cycles` : '#'}
                        className="hidden sm:flex items-center gap-1.5 shrink-0 text-sm text-muted-foreground hover:text-foreground transition-colors"
                     >
                        <CyclePlayIcon className="size-3.5" />
                        <span className="truncate max-w-[120px]">{cycle.name}</span>
                     </Link>
                  </>
               )}

               <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />

               {/* Issue Identifier & Title */}
               <div className="flex items-center gap-1.5 min-w-0 max-w-[300px] sm:max-w-[450px] lg:max-w-[600px]">
                  <span className="text-sm font-medium text-muted-foreground shrink-0">
                     {displayIdentifier}
                  </span>
                  {displayTitle && (
                     <span className="text-sm font-medium text-foreground truncate">
                        {displayTitle}
                     </span>
                  )}
                  {isIssueLoading && !displayTitle && (
                     <span className="text-xs text-muted-foreground/60 animate-pulse">
                        {translateCommon('loading')}
                     </span>
                  )}
               </div>

               {/* Full Linear-Style More Actions Dropdown Menu */}
               <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                     <button
                        type="button"
                        className="p-1 rounded-md hover:bg-muted/60 text-muted-foreground hover:text-foreground transition-colors"
                        aria-label={translate('moreOptions')}
                     >
                        <MoreHorizontal className="size-3.5" />
                     </button>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent align="start" className="w-64">
                     {/* Section 1: Due date & Links */}
                     <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                           <Calendar className="size-4 mr-2" />
                           <span>{translate('dueDate')}</span>
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-56">
                           <DropdownMenuItem onClick={() => handleSetDueDate(tomorrow)}>
                              <Calendar className="size-4 mr-2" />
                              <span>{translate('tomorrow')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem onClick={() => handleSetDueDate(endOfWeek)}>
                              <Calendar className="size-4 mr-2" />
                              <span>{translate('endOfThisWeek')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem onClick={() => handleSetDueDate(inOneWeek)}>
                              <Calendar className="size-4 mr-2" />
                              <span>{translate('inOneWeek')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuSeparator />
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('pickACustomDueDate'))}
                           >
                              <Calendar className="size-4 mr-2" />
                              <span>{translate('custom')}</span>
                           </DropdownMenuItem>
                        </DropdownMenuSubContent>
                     </DropdownMenuSub>

                     <DropdownMenuItem onClick={() => handleCopy(issueUrl, translate('issueLink'))}>
                        <Link2 className="size-4 mr-2" />
                        <span>{translate('addLink')}</span>
                     </DropdownMenuItem>

                     <DropdownMenuItem
                        onClick={() => toast.info(translate('documentLinkingAvailableInProject'))}
                     >
                        <FileText className="size-4 mr-2" />
                        <span>{translate('addDocument')}</span>
                     </DropdownMenuItem>

                     <DropdownMenuSeparator />

                     {/* Section 2: Create related */}
                     <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                           <Plus className="size-4 mr-2" />
                           <span>{translate('createRelated')}</span>
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-52">
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('useAddSubIssuesBelow'))}
                           >
                              <FileText className="size-4 mr-2" />
                              <span>{translate('issue2')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('useAddSubIssuesBelow'))}
                           >
                              <Plus className="size-4 mr-2" />
                              <span>{translate('subIssue')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('parentIssueRelation'))}
                           >
                              <GitMerge className="size-4 mr-2" />
                              <span>{translate('parentIssue')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('blockedIssueRelation'))}
                           >
                              <MinusCircle className="size-4 mr-2" />
                              <span>{translate('blockedIssue')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('blockingIssueRelation'))}
                           >
                              <ShieldAlert className="size-4 mr-2" />
                              <span>{translate('blockingIssue')}</span>
                           </DropdownMenuItem>
                        </DropdownMenuSubContent>
                     </DropdownMenuSub>

                     {/* Section 3: Mark as */}
                     <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                           <AlertCircle className="size-4 mr-2" />
                           <span>{translate('markAs')}</span>
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-52">
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('markedAsParent'))}
                           >
                              <span>{translate('parentOf')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('markedAsSubIssue'))}
                           >
                              <span>{translate('subIssueOf')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('markedAsRelated'))}
                           >
                              <span>{translate('relatedTo')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('markedAsBlockedBy'))}
                           >
                              <span>{translate('blockedBy')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('markedAsBlocking'))}
                           >
                              <span>{translate('blocking')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('markedAsDuplicate'))}
                           >
                              <span>{translate('duplicateOf')}</span>
                           </DropdownMenuItem>
                        </DropdownMenuSubContent>
                     </DropdownMenuSub>

                     <DropdownMenuSeparator />

                     {/* Section 4: Copy Submenu */}
                     <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                           <Copy className="size-4 mr-2" />
                           <span>{translateCommon('copy')}</span>
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-60">
                           <DropdownMenuItem onClick={() => handleCopy(displayIdentifier, 'ID')}>
                              <Copy className="size-4 mr-2" />
                              <span>{translate('copyId')}</span>
                           </DropdownMenuItem>

                           <DropdownMenuItem onClick={() => handleCopy(issueUrl, 'URL')}>
                              <Link2 className="size-4 mr-2" />
                              <span>{translate('copyUrl')}</span>
                           </DropdownMenuItem>

                           {displayTitle && (
                              <DropdownMenuItem onClick={() => handleCopy(displayTitle, 'title')}>
                                 <FileText className="size-4 mr-2" />
                                 <span>{translate('copyTitle')}</span>
                              </DropdownMenuItem>
                           )}

                           {displayTitle && (
                              <DropdownMenuItem
                                 onClick={() =>
                                    handleCopy(
                                       `[${displayTitle}](${issueUrl})`,
                                       translate('titleAsLink')
                                    )
                                 }
                              >
                                 <Link2 className="size-4 mr-2" />
                                 <span>{translate('copyTitleAsLink')}</span>
                              </DropdownMenuItem>
                           )}

                           <DropdownMenuItem
                              onClick={() =>
                                 handleCopy(
                                    issue?.description || displayTitle || '',
                                    translate('descriptionAsMarkdown')
                                 )
                              }
                           >
                              <FileText className="size-4 mr-2" />
                              <span>{translate('copyDescriptionAsMarkdown')}</span>
                           </DropdownMenuItem>

                           <DropdownMenuItem
                              onClick={() =>
                                 handleCopy(
                                    `# ${displayIdentifier}: ${displayTitle}\n\n${issue?.description || ''}`,
                                    translate('contentAsMarkdown')
                                 )
                              }
                           >
                              <FileText className="size-4 mr-2" />
                              <span>{translate('copyContentAsMarkdown')}</span>
                           </DropdownMenuItem>

                           {branchName && (
                              <DropdownMenuItem
                                 onClick={() => handleCopy(branchName, translate('gitBranchName'))}
                              >
                                 <GitBranch className="size-4 mr-2" />
                                 <span>{translate('copyGitBranchName')}</span>
                              </DropdownMenuItem>
                           )}

                           <DropdownMenuItem
                              onClick={() =>
                                 handleCopy(
                                    translate('pleaseReviewThisIssueDisplay', {
                                       displayIdentifier,
                                       displayTitle: displayTitle ?? '',
                                       issueUrl,
                                    }),
                                    translate('asPrompt')
                                 )
                              }
                           >
                              <ExternalLink className="size-4 mr-2" />
                              <span>{translate('copyAsPrompt')}</span>
                           </DropdownMenuItem>
                        </DropdownMenuSubContent>
                     </DropdownMenuSub>

                     <DropdownMenuItem
                        disabled={!issue}
                        onClick={() =>
                           issue && openModal({ copyDraft: buildIssueCopyDraft(issue) })
                        }
                     >
                        <CopyPlus className="size-4 mr-2" />
                        <span>{translate('makeACopy')}</span>
                     </DropdownMenuItem>

                     {/* Section 5: Convert to */}
                     <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                           <ArrowRightLeft className="size-4 mr-2" />
                           <span>{translate('convertTo')}</span>
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-48">
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('convertToProject'))}
                           >
                              <Box className="size-4 mr-2" />
                              <span>{translate('project')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('convertToTemplate'))}
                           >
                              <FileText className="size-4 mr-2" />
                              <span>{translate('template')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.info(translate('convertToRecurringIssue'))}
                           >
                              <Repeat className="size-4 mr-2" />
                              <span>{translate('recurringIssue')}</span>
                           </DropdownMenuItem>
                        </DropdownMenuSubContent>
                     </DropdownMenuSub>

                     <DropdownMenuSeparator />

                     {/* Section 6: Reminders */}
                     <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                           <Clock className="size-4 mr-2" />
                           <span>{translate('remindMe')}</span>
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-44">
                           <DropdownMenuItem
                              onClick={() => toast.success(translate('reminderSetForLaterToday'))}
                           >
                              <span>{translate('laterToday')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.success(translate('reminderSetForTomorrow'))}
                           >
                              <span>{translate('tomorrow')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem
                              onClick={() => toast.success(translate('reminderSetForNextWeek'))}
                           >
                              <span>{translate('nextWeek')}</span>
                           </DropdownMenuItem>
                        </DropdownMenuSubContent>
                     </DropdownMenuSub>

                     <DropdownMenuSeparator />

                     {/* Section 7: History & Delete */}
                     <DropdownMenuItem
                        onClick={() => toast.info(translate('viewingDescriptionHistoryInActivity'))}
                     >
                        <History className="size-4 mr-2" />
                        <span>{translate('showDescriptionHistory')}</span>
                     </DropdownMenuItem>

                     <DropdownMenuItem
                        onClick={() => setDeleteDialogOpen(true)}
                        className="text-destructive focus:text-destructive focus:bg-destructive/10"
                     >
                        <Trash2 className="size-4 mr-2" />
                        <span>{translateCommon('delete')}</span>
                     </DropdownMenuItem>
                  </DropdownMenuContent>
               </DropdownMenu>
            </div>

            {/* Prev / Next Navigation */}
            <div className="flex items-center gap-1 shrink-0">
               {index >= 0 && (
                  <span className="text-xs text-muted-foreground mr-1">
                     {index + 1} / {issues.length}
                  </span>
               )}
               <Button
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  disabled={!previousIssue}
                  asChild={!!previousIssue}
               >
                  {previousIssue ? (
                     <Link
                        href={`/${orgId ?? ''}/issue/${previousIssue.identifier}`}
                        aria-label={translate('previousIssue')}
                     >
                        <ChevronUp className="size-4" />
                     </Link>
                  ) : (
                     <ChevronUp className="size-4" />
                  )}
               </Button>
               <Button
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  disabled={!nextIssue}
                  asChild={!!nextIssue}
               >
                  {nextIssue ? (
                     <Link
                        href={`/${orgId ?? ''}/issue/${nextIssue.identifier}`}
                        aria-label={translate('nextIssue')}
                     >
                        <ChevronDown className="size-4" />
                     </Link>
                  ) : (
                     <ChevronDown className="size-4" />
                  )}
               </Button>
            </div>
         </div>

         {/* Delete Confirmation Alert Dialog */}
         <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>{translate('deleteIssue')}</AlertDialogTitle>
                  <AlertDialogDescription>
                     {translate.rich(
                        displayTitle ? 'deleteIssueWithTitleWarning' : 'deleteIssueWarning',
                        {
                           strong: (chunks) => <strong>{chunks}</strong>,
                           identifier: displayIdentifier,
                           title: displayTitle ?? '',
                        }
                     )}
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>{translateCommon('cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                     onClick={handleDelete}
                     className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                     {translateCommon('delete')}
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
      </>
   );
}
