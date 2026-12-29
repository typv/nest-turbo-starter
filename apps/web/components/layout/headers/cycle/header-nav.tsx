'use client';

import { CyclePlayIcon } from '@/components/common/cycles/cycle-line';
import { Button } from '@/components/ui/button';
import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
   AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useCycles, useDeleteCycle, useEndCycleToday } from '@/hooks/queries/use-cycles-query';
import { useTeams } from '@/hooks/queries/use-teams-query';
import { ChevronRight, CircleStop, Link2, MoreHorizontal, Star, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { CycleView } from '@/components/common/issues/cycle-issues';
import QueryErrorState from '@/components/common/query-error-state';
import { useTranslations } from 'use-intl';

export default function HeaderNav({ cycleView }: { cycleView: CycleView }) {
   const tCatalog = useTranslations('catalog');
   const translate = useTranslations('layout');
   const translateCommon = useTranslations('common');

   const { orgId, teamId } = useParams<{ orgId: string; teamId: string }>();
   const { data: teams = [], isLoading, error: teamsError, refetch: refetchTeams } = useTeams();
   const team = teams.find((t) => t.id === teamId);
   const { data: cycles = [], error: cyclesError, refetch: refetchCycles } = useCycles(teamId);
   const endTodayMutation = useEndCycleToday();
   const deleteCycleMutation = useDeleteCycle();
   if (teamsError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.team')}
            error={teamsError}
            onRetry={() => refetchTeams()}
            compact
         />
      );
   }
   if (!team) {
      return (
         <div className="w-full flex items-center gap-2 border-b py-1.5 px-6 h-10">
            <SidebarTrigger />
            <span className="text-sm text-muted-foreground">
               {isLoading ? translate('loadingTeam') : translateCommon('teamNotFound')}
            </span>
         </div>
      );
   }
   if (cyclesError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.cycles')}
            error={cyclesError}
            onRetry={() => refetchCycles()}
            compact
         />
      );
   }
   const cycle = cycles.find((c) => c.status === (cycleView === 'active' ? 'current' : 'upcoming'));
   const cycleName =
      cycle?.name ??
      (cycleView === 'active' ? translate('currentCycle') : translate('upcomingCycle'));

   const handleCopyLink = () => {
      const url = `${window.location.origin}/${orgId}/team/${team.id}/cycle/${cycleView}`;
      navigator.clipboard.writeText(url);
      toast.success(translate('linkCopiedToClipboard'));
   };

   return (
      <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10">
         <div className="flex items-center gap-2 min-w-0">
            <SidebarTrigger />
            <Link
               href={`/${orgId}/team/${team.id}/overview`}
               className="flex items-center gap-1.5 min-w-0 hover:opacity-80"
            >
               <div className="inline-flex size-5 bg-muted/50 items-center justify-center rounded shrink-0 text-xs">
                  {team.icon}
               </div>
               <span className="text-sm font-medium truncate">{team.name}</span>
            </Link>
            <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
            <Link
               href={`/${orgId}/team/${team.id}/cycles`}
               className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
               {translateCommon('cycles')}
            </Link>
            <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
            <div className="flex items-center gap-1.5 min-w-0">
               <CyclePlayIcon className="size-3.5" />
               <span className="text-sm font-medium truncate">{cycleName}</span>
            </div>
            <Button variant="ghost" size="icon" className="size-6 text-muted-foreground ml-1">
               <Star className="size-3.5" />
            </Button>
            <DropdownMenu>
               <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="size-6 text-muted-foreground">
                     <MoreHorizontal className="size-3.5" />
                  </Button>
               </DropdownMenuTrigger>
               <DropdownMenuContent align="start">
                  <DropdownMenuItem onClick={handleCopyLink}>
                     <Link2 className="size-3.5" />
                     {translate('copyLink')}
                  </DropdownMenuItem>
                  {cycleView === 'active' && cycle?.status === 'current' && (
                     <AlertDialog>
                        <AlertDialogTrigger asChild>
                           <DropdownMenuItem onSelect={(event) => event.preventDefault()}>
                              <CircleStop className="size-3.5" />
                              {translate('endCycleToday')}
                           </DropdownMenuItem>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                           <AlertDialogHeader>
                              <AlertDialogTitle>
                                 {translate('endNameToday', { name: cycle.name })}
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                 {translate('theCycleEndsAtThe')}
                              </AlertDialogDescription>
                           </AlertDialogHeader>
                           <AlertDialogFooter>
                              <AlertDialogCancel disabled={endTodayMutation.isPending}>
                                 {translateCommon('cancel')}
                              </AlertDialogCancel>
                              <AlertDialogAction
                                 disabled={endTodayMutation.isPending}
                                 onClick={() => endTodayMutation.mutate(cycle.id)}
                              >
                                 {translate('endCycleToday')}
                              </AlertDialogAction>
                           </AlertDialogFooter>
                        </AlertDialogContent>
                     </AlertDialog>
                  )}
                  {cycle && (
                     <AlertDialog>
                        <AlertDialogTrigger asChild>
                           <DropdownMenuItem onSelect={(event) => event.preventDefault()}>
                              <Trash2 className="size-3.5" />
                              {translate('deleteCycle')}
                           </DropdownMenuItem>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                           <AlertDialogHeader>
                              <AlertDialogTitle>
                                 {translate('deleteName', { name: cycle.name })}
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                 {translate('issuesInThisCycleWill')}
                              </AlertDialogDescription>
                           </AlertDialogHeader>
                           <AlertDialogFooter>
                              <AlertDialogCancel>{translateCommon('cancel')}</AlertDialogCancel>
                              <AlertDialogAction
                                 onClick={() => deleteCycleMutation.mutate(cycle.id)}
                              >
                                 {translate('deleteCycle')}
                              </AlertDialogAction>
                           </AlertDialogFooter>
                        </AlertDialogContent>
                     </AlertDialog>
                  )}
               </DropdownMenuContent>
            </DropdownMenu>
         </div>
      </div>
   );
}
