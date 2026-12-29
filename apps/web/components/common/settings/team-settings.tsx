'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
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
   ChevronRight,
   Lock,
   RefreshCcw,
   Repeat,
   Settings,
   Tag,
   Target,
   Users,
   Workflow,
   Zap,
   Loader2,
   Trash2,
   AlertTriangle,
   SlidersHorizontal,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { SettingsCard, SettingsRow, SettingsSection } from './shared';
import { toast } from 'sonner';

interface TeamSettingsProps {
   teamId: string;
}

const EMOJI_PRESETS = ['🛠️', '🎨', '⚡', '🚀', '🔒', '📱', '🌐', '📊', '💡', '🧪', '📦', '🎯'];

function TeamSettingsSkeleton() {
   return (
      <div className="max-w-2xl mx-auto px-6 py-10 space-y-8 animate-in fade-in-50 duration-200">
         <div className="flex items-center gap-3">
            <div className="size-9 bg-muted/40 rounded-md animate-pulse" />
            <div className="space-y-2 flex-1">
               <div className="h-6 w-48 bg-muted/40 rounded animate-pulse" />
               <div className="h-4 w-64 bg-muted/40 rounded animate-pulse" />
            </div>
         </div>
         <div className="space-y-4">
            <div className="h-32 w-full bg-muted/20 rounded-lg border border-border/40 animate-pulse" />
            <div className="h-28 w-full bg-muted/20 rounded-lg border border-border/40 animate-pulse" />
            <div className="h-36 w-full bg-muted/20 rounded-lg border border-border/40 animate-pulse" />
         </div>
      </div>
   );
}

import {
   useTeam,
   useUpdateTeam,
   useDeleteTeam,
   useToggleJoinTeam,
} from '@/hooks/queries/use-teams-query';
import { Team } from '@/services/teams.service';
import { useCycles } from '@/hooks/queries/use-cycles-query';
import { useLabels } from '@/hooks/queries/use-labels-query';
import { CycleSettingsDialog } from '@/components/common/cycles/cycle-settings-dialog';
import { useTranslations } from 'use-intl';

export default function TeamSettings({ teamId }: TeamSettingsProps) {
   const t = useTranslations('settings');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const router = useRouter();
   const { data: team, isLoading } = useTeam(teamId);
   const { data: cycles = [] } = useCycles(teamId);
   const { data: labels = [] } = useLabels('issue');
   const updateTeamMutation = useUpdateTeam();
   const deleteTeamMutation = useDeleteTeam();
   const toggleJoinMutation = useToggleJoinTeam();
   const updateTeam = (id: string, data: Partial<Team>) =>
      updateTeamMutation.mutateAsync({ id, data });
   const deleteTeam = (id: string) => deleteTeamMutation.mutateAsync(id);
   const toggleJoin = (id: string) => toggleJoinMutation.mutateAsync(id);

   // Dialog states
   const [generalOpen, setGeneralOpen] = React.useState(false);
   const [permissionsOpen, setPermissionsOpen] = React.useState(false);
   const [leaveOpen, setLeaveOpen] = React.useState(false);
   const [retireOpen, setRetireOpen] = React.useState(false);
   const [deleteOpen, setDeleteOpen] = React.useState(false);
   const [cycleSettingsOpen, setCycleSettingsOpen] = React.useState(false);
   const [estimateSettingsOpen, setEstimateSettingsOpen] = React.useState(false);

   // General form state
   const [name, setName] = React.useState(team?.name || '');
   const [icon, setIcon] = React.useState(team?.icon || '⚡');
   const [description, setDescription] = React.useState(team?.description || '');
   const [isUpdating, setIsUpdating] = React.useState(false);
   const [estimateEnabled, setEstimateEnabled] = React.useState(false);
   const [estimateScale, setEstimateScale] = React.useState<
      'exponential' | 'fibonacci' | 'linear' | 't-shirt'
   >('fibonacci');
   const [estimateExtended, setEstimateExtended] = React.useState(false);
   const [estimateZero, setEstimateZero] = React.useState(false);
   const [unestimatedAsOne, setUnestimatedAsOne] = React.useState(true);

   // Delete confirmation state
   const [deleteConfirmText, setDeleteConfirmText] = React.useState('');
   const [isDeleting, setIsDeleting] = React.useState(false);

   React.useEffect(() => {
      if (team) {
         setName(team.name);
         setIcon(team.icon);
         setDescription(team.description || '');
         setEstimateEnabled(team.estimateEnabled ?? false);
         setEstimateScale(team.estimateScale ?? 'fibonacci');
         setEstimateExtended(team.estimateExtended ?? false);
         setEstimateZero(team.estimateZero ?? false);
         setUnestimatedAsOne(team.unestimatedAsOne ?? true);
      }
   }, [team]);

   if (isLoading) {
      return <TeamSettingsSkeleton />;
   }

   if (!team) {
      return (
         <div className="max-w-2xl mx-auto px-6 py-16 flex flex-col items-center justify-center gap-3 text-center animate-in fade-in-50 duration-200">
            <h1 className="text-xl font-semibold">{tCommon('teamNotFound')}</h1>
            <p className="text-sm text-muted-foreground">{t('theRequestedTeamDoesNot')}</p>
            <Link
               href={`/${orgId ?? ''}/teams`}
               className="mt-2 text-xs px-3 py-1.5 rounded-md border border-border/80 bg-accent hover:bg-accent/80 transition-colors font-medium text-foreground"
            >
               {t('backToTeams')}
            </Link>
         </div>
      );
   }

   const handleSaveGeneral = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!name.trim()) {
         toast.error(t('teamNameCannotBeEmpty'));
         return;
      }
      setIsUpdating(true);
      try {
         await updateTeam(team.id, {
            name: name.trim(),
            icon,
            description: description.trim() || undefined,
         });
         toast.success(t('teamSettingsUpdated'));
         setGeneralOpen(false);
      } catch (err: unknown) {
         toast.error(err instanceof Error ? err.message : t('couldNotUpdateTeam'));
      } finally {
         setIsUpdating(false);
      }
   };

   const handleLeaveTeam = async () => {
      try {
         await toggleJoin(team.id);
         toast.success(t('youLeftTeamName', { name: team.name }));
         setLeaveOpen(false);
         router.push(`/${orgId}/teams`);
      } catch (err: unknown) {
         toast.error(err instanceof Error ? err.message : t('couldNotLeaveTeam'));
      }
   };

   const handleJoinTeam = async () => {
      try {
         await toggleJoin(team.id);
         toast.success(t('youJoinedTeamName', { name: team.name }));
      } catch (err: unknown) {
         toast.error(err instanceof Error ? err.message : t('couldNotJoinTeam'));
      }
   };

   const handleSaveEstimates = async () => {
      try {
         await updateTeam(team.id, {
            estimateEnabled,
            estimateScale,
            estimateExtended,
            estimateZero,
            unestimatedAsOne,
         });
         toast.success(t('estimateSettingsUpdated'));
         setEstimateSettingsOpen(false);
      } catch (err: unknown) {
         toast.error(err instanceof Error ? err.message : t('couldNotUpdateEstimateSettings'));
      }
   };

   const handleRetireTeam = async () => {
      toast.error(t('teamRetirementIsNotSupported'));
   };

   const handleDeleteTeam = async () => {
      if (deleteConfirmText.trim() !== team.id) {
         toast.error(t('pleaseTypeIdToConfirm', { id: team.id }));
         return;
      }
      setIsDeleting(true);
      try {
         await deleteTeam(team.id);
         toast.success(t('teamNamePermanentlyDeleted', { name: team.name }));
         setDeleteOpen(false);
         router.push(`/${orgId}/teams`);
      } catch (err: unknown) {
         toast.error(err instanceof Error ? err.message : t('couldNotDeleteTeam'));
      } finally {
         setIsDeleting(false);
      }
   };

   return (
      <div className="w-full overflow-y-auto h-full">
         <div className="max-w-2xl mx-auto px-6 py-10 pb-20">
            <div className="flex items-center gap-3">
               <span className="inline-flex size-9 bg-muted/50 items-center justify-center rounded-md text-lg">
                  {team.icon}
               </span>
               <div className="flex-1">
                  <h1 className="text-2xl font-medium">{team.name}</h1>
                  <p className="text-sm text-muted-foreground">
                     {team.description || t('accessibleToAllWorkspaceMembers')}
                  </p>
               </div>
               <Link
                  href={`/${orgId}/team/${team.id}/overview`}
                  className="text-sm inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors"
               >
                  {t('teamOverview')}
                  <ChevronRight className="size-4" />
               </Link>
            </div>

            <div className="flex flex-col gap-10 mt-10">
               <SettingsSection>
                  <SettingsCard>
                     <SettingsRow
                        icon={<Settings className="size-4" />}
                        title={t('general')}
                        description={t('nameIdentifierIconAndDescription')}
                        chevron
                        onClick={() => setGeneralOpen(true)}
                     />
                     <SettingsRow
                        icon={<Lock className="size-4" />}
                        title={t('accessAndPermissions')}
                        description={t('manageTeamVisibilityAndMember')}
                        chevron
                        onClick={() => setPermissionsOpen(true)}
                     />
                     <Link href={`/${orgId}/team/${team.id}/members`} className="block">
                        <SettingsRow
                           icon={<Users className="size-4" />}
                           title={tCommon('members')}
                           description={t('manageTeamMembers')}
                           trailing={
                              <span>{t('countMembers', { count: team.members.length })}</span>
                           }
                           chevron
                        />
                     </Link>
                     <SettingsRow
                        icon={<Zap className="size-4" />}
                        title={t('slackNotifications')}
                        description={t('broadcastNotificationsToSlack')}
                        trailing={<span>{tCommon('unavailable')}</span>}
                        chevron
                        onClick={() => toast.info(t('connectSlackFromIntegrationsSettings'))}
                     />
                  </SettingsCard>
               </SettingsSection>

               <SettingsSection title={t('issuesProjectsAndDocs')}>
                  <SettingsCard>
                     <Link href={`/${orgId}/settings/issue-labels`} className="block">
                        <SettingsRow
                           icon={<Tag className="size-4" />}
                           title={t('issueLabels')}
                           description={t('labelsAvailableToThisTeams')}
                           trailing={<span>{t('countLabels', { count: labels.length })}</span>}
                           chevron
                        />
                     </Link>
                     <SettingsRow
                        icon={<Repeat className="size-4" />}
                        title={t('recurringIssues')}
                        description={t('automaticallyCreateIssuesOnA')}
                        trailing={<span>{tCommon('unavailable')}</span>}
                        chevron
                        onClick={() => toast.error(t('recurringIssuesAreNotEnabled'))}
                     />
                     <SettingsRow
                        icon={<Target className="size-4" />}
                        title={t('estimates')}
                        description={t('measureIssueEffortAndCycle')}
                        trailing={<span>{team.estimateEnabled ? t('enabled') : t('off')}</span>}
                        chevron
                        onClick={() => setEstimateSettingsOpen(true)}
                     />
                  </SettingsCard>
               </SettingsSection>

               <SettingsSection title={t('workflow')}>
                  <SettingsCard>
                     <SettingsRow
                        icon={<Target className="size-4" />}
                        title={t('issueStatuses')}
                        description={t('customizeThisTeamsIssueWorkflow')}
                        trailing={<span>{t('manageWorkflow')}</span>}
                        chevron
                        onClick={() =>
                           router.push(`/${orgId}/settings/teams/${team.id}/issue-statuses`)
                        }
                     />
                     <SettingsRow
                        icon={<Workflow className="size-4" />}
                        title={t('workflowsAutomations')}
                        description={t('manageIssueAutomationsAndGit')}
                        chevron
                        onClick={() => toast.error(t('teamAutomationsAreNotConfigured'))}
                     />
                     <Link href={`/${orgId}/team/${team.id}/cycles`} className="block">
                        <SettingsRow
                           icon={<RefreshCcw className="size-4" />}
                           title={tCommon('cycles')}
                           description={t('focusYourTeamOverShort')}
                           trailing={
                              <span>{cycles.length > 0 ? t('cyclesActive') : t('off')}</span>
                           }
                           chevron
                        />
                     </Link>
                     <SettingsRow
                        icon={<SlidersHorizontal className="size-4" />}
                        title={t('cycleSettings')}
                        description={t('configureCadenceCooldownAndUpcoming')}
                        chevron
                        onClick={() => setCycleSettingsOpen(true)}
                     />
                  </SettingsCard>
               </SettingsSection>

               <SettingsSection title={t('membership')}>
                  <SettingsCard>
                     {team.joined ? (
                        <SettingsRow
                           title={tCommon('leaveTeam')}
                           description={t('removeYourselfAsAMember')}
                           trailing={
                              <Button
                                 size="xs"
                                 variant="ghost"
                                 disabled={toggleJoinMutation.isPending}
                                 onClick={() => setLeaveOpen(true)}
                              >
                                 {t('leaveTeam')}
                              </Button>
                           }
                        />
                     ) : (
                        <SettingsRow
                           title={t('joinTeam')}
                           description={t('joinThisTeamToReceive')}
                           trailing={
                              <Button
                                 size="xs"
                                 variant="secondary"
                                 disabled={toggleJoinMutation.isPending}
                                 onClick={handleJoinTeam}
                              >
                                 {toggleJoinMutation.isPending ? t('joining') : t('joinTeam')}
                              </Button>
                           }
                        />
                     )}
                  </SettingsCard>
               </SettingsSection>

               <SettingsSection title={t('dangerZone')}>
                  <SettingsCard>
                     <SettingsRow
                        title={t('retireTeam')}
                        description={t('preventCreatingAndUpdatingIssues')}
                        muted
                        trailing={
                           <Button size="xs" variant="ghost" onClick={() => setRetireOpen(true)}>
                              {t('retire')}
                           </Button>
                        }
                     />
                     <SettingsRow
                        title={t('deleteTeam')}
                        description={t('permanentlyDeleteThisTeamAnd')}
                        muted
                        trailing={
                           <Button
                              size="xs"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              onClick={() => {
                                 setDeleteConfirmText('');
                                 setDeleteOpen(true);
                              }}
                           >
                              {t('delete')}
                           </Button>
                        }
                     />
                  </SettingsCard>
               </SettingsSection>
            </div>
         </div>

         {/* General Settings Dialog */}
         <Dialog open={generalOpen} onOpenChange={setGeneralOpen}>
            <DialogContent className="sm:max-w-[480px]">
               <form onSubmit={handleSaveGeneral}>
                  <DialogHeader>
                     <DialogTitle>{t('teamGeneralSettings')}</DialogTitle>
                     <DialogDescription>{t('updateTeamNameIconAnd')}</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                     <div className="space-y-1.5">
                        <Label htmlFor="edit-team-name">{t('teamName')}</Label>
                        <Input
                           id="edit-team-name"
                           value={name}
                           onChange={(e) => setName(e.target.value)}
                           disabled={isUpdating}
                           required
                        />
                     </div>
                     <div className="space-y-1.5">
                        <Label>{t('teamIcon')}</Label>
                        <div className="flex flex-wrap gap-2 p-2 rounded-lg border border-border/40">
                           {EMOJI_PRESETS.map((emoji) => (
                              <button
                                 key={emoji}
                                 type="button"
                                 onClick={() => setIcon(emoji)}
                                 className={`size-8 rounded flex items-center justify-center text-base transition-all ${
                                    icon === emoji
                                       ? 'bg-primary/20 ring-2 ring-primary'
                                       : 'hover:bg-sidebar'
                                 }`}
                              >
                                 {emoji}
                              </button>
                           ))}
                        </div>
                     </div>
                     <div className="space-y-1.5">
                        <Label htmlFor="edit-team-desc">{tCommon('description')}</Label>
                        <Textarea
                           id="edit-team-desc"
                           value={description}
                           onChange={(e) => setDescription(e.target.value)}
                           disabled={isUpdating}
                           rows={2}
                        />
                     </div>
                  </div>
                  <DialogFooter>
                     <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setGeneralOpen(false)}
                     >
                        {tCommon('cancel')}
                     </Button>
                     <Button type="submit" size="sm" disabled={isUpdating || !name.trim()}>
                        {isUpdating ? (
                           <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                           tCommon('saveChanges')
                        )}
                     </Button>
                  </DialogFooter>
               </form>
            </DialogContent>
         </Dialog>

         {/* Access and Permissions Dialog */}
         <Dialog open={permissionsOpen} onOpenChange={setPermissionsOpen}>
            <DialogContent className="sm:max-w-[480px]">
               <DialogHeader>
                  <DialogTitle>{t('accessPermissions')}</DialogTitle>
                  <DialogDescription>{t('controlWhoCanViewJoin')}</DialogDescription>
               </DialogHeader>
               <div className="space-y-4 py-4">
                  <div className="p-3 rounded-lg border border-border/60 bg-muted/20 space-y-1">
                     <span className="font-medium text-xs">{t('publicToWorkspace')}</span>
                     <p className="text-xs text-muted-foreground">{t('anyMemberInTheWorkspace')}</p>
                  </div>
               </div>
               <DialogFooter>
                  <Button type="button" size="sm" onClick={() => setPermissionsOpen(false)}>
                     {t('done')}
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>

         <CycleSettingsDialog
            teamId={team.id}
            open={cycleSettingsOpen}
            onOpenChange={setCycleSettingsOpen}
         />

         <Dialog open={estimateSettingsOpen} onOpenChange={setEstimateSettingsOpen}>
            <DialogContent className="sm:max-w-[480px]">
               <DialogHeader>
                  <DialogTitle>{t('issueEstimates')}</DialogTitle>
                  <DialogDescription>{t('enableTeamEstimatesToUse')}</DialogDescription>
               </DialogHeader>
               <div className="space-y-4 py-4">
                  <div className="flex items-center justify-between gap-4">
                     <div>
                        <Label>{t('enableEstimates')}</Label>
                        <p className="text-xs text-muted-foreground">
                           {t('estimateValuesAreStoredOn')}
                        </p>
                     </div>
                     <Switch checked={estimateEnabled} onCheckedChange={setEstimateEnabled} />
                  </div>
                  <div className="space-y-1.5">
                     <Label>{t('scale')}</Label>
                     <Select
                        value={estimateScale}
                        onValueChange={(value) => setEstimateScale(value as typeof estimateScale)}
                        disabled={!estimateEnabled}
                     >
                        <SelectTrigger>
                           <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                           <SelectItem value="exponential">{t('exponential1248')}</SelectItem>
                           <SelectItem value="fibonacci">{t('fibonacci1235')}</SelectItem>
                           <SelectItem value="linear">{t('linear1234')}</SelectItem>
                           <SelectItem value="t-shirt">{t('tShirtXsSM')}</SelectItem>
                        </SelectContent>
                     </Select>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                     <Label>{t('extendedScale')}</Label>
                     <Switch
                        checked={estimateExtended}
                        onCheckedChange={setEstimateExtended}
                        disabled={!estimateEnabled}
                     />
                  </div>
                  <div className="flex items-center justify-between gap-4">
                     <Label>{t('allowZeroEstimates')}</Label>
                     <Switch
                        checked={estimateZero}
                        onCheckedChange={setEstimateZero}
                        disabled={!estimateEnabled}
                     />
                  </div>
                  <div className="flex items-center justify-between gap-4">
                     <div>
                        <Label>{t('countUnestimatedIssuesAs1')}</Label>
                        <p className="text-xs text-muted-foreground">
                           {t('usedForCycleEffortUntil')}
                        </p>
                     </div>
                     <Switch
                        checked={unestimatedAsOne}
                        onCheckedChange={setUnestimatedAsOne}
                        disabled={!estimateEnabled}
                     />
                  </div>
               </div>
               <DialogFooter>
                  <Button
                     type="button"
                     variant="ghost"
                     size="sm"
                     onClick={() => setEstimateSettingsOpen(false)}
                  >
                     {tCommon('cancel')}
                  </Button>
                  <Button type="button" size="sm" onClick={handleSaveEstimates}>
                     {tCommon('saveSettings')}
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>

         {/* Leave Team Alert Dialog */}
         <AlertDialog open={leaveOpen} onOpenChange={setLeaveOpen}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>{t('leaveTeamName', { name: team.name })}</AlertDialogTitle>
                  <AlertDialogDescription>{t('youWillBeRemovedFrom')}</AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                     disabled={toggleJoinMutation.isPending}
                     onClick={handleLeaveTeam}
                  >
                     {toggleJoinMutation.isPending ? t('leaving') : tCommon('leaveTeam')}
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>

         {/* Retire Team Alert Dialog */}
         <AlertDialog open={retireOpen} onOpenChange={setRetireOpen}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>{t('retireTeamName', { name: team.name })}</AlertDialogTitle>
                  <AlertDialogDescription>
                     {t('retiringATeamPreventsCreating')}
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={handleRetireTeam}>
                     {t('retireTeam')}
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>

         {/* Delete Team Dialog */}
         <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <DialogContent className="sm:max-w-[480px]">
               <DialogHeader>
                  <div className="flex items-center gap-2 text-destructive">
                     <AlertTriangle className="size-5" />
                     <DialogTitle className="text-destructive">
                        {t('deleteTeamName', { name: team.name })}
                     </DialogTitle>
                  </div>
                  <DialogDescription className="pt-1 text-xs">
                     {t('thisActionCannotBeUndone')}
                  </DialogDescription>
               </DialogHeader>
               <div className="space-y-3 py-3">
                  <Label className="text-xs">
                     {t.rich('pleaseTypeIdToConfirm2', {
                        strong: (chunks) => (
                           <strong className="font-semibold text-foreground">{chunks}</strong>
                        ),
                        id: team.id,
                     })}
                  </Label>
                  <Input
                     placeholder={team.id}
                     value={deleteConfirmText}
                     onChange={(e) => setDeleteConfirmText(e.target.value)}
                     disabled={isDeleting}
                     className="h-8 text-xs font-mono"
                  />
               </div>
               <DialogFooter>
                  <Button
                     type="button"
                     variant="ghost"
                     size="sm"
                     onClick={() => setDeleteOpen(false)}
                     disabled={isDeleting}
                  >
                     {tCommon('cancel')}
                  </Button>
                  <Button
                     type="button"
                     variant="destructive"
                     size="sm"
                     disabled={isDeleting || deleteConfirmText.trim() !== team.id}
                     onClick={handleDeleteTeam}
                     className="gap-1.5"
                  >
                     {isDeleting ? (
                        <Loader2 className="size-3.5 animate-spin" />
                     ) : (
                        <Trash2 className="size-3.5" />
                     )}
                     {t('permanentlyDelete')}
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>
      </div>
   );
}
