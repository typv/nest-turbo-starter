'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useTeam } from '@/hooks/queries/use-teams-query';
import QueryErrorState from '@/components/common/query-error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { RiDonutChartFill } from '@remixicon/react';
import { Box, CopyMinus, Layers, Settings } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'use-intl';

/**
 * Team Home — "Overview" tab: team identity and quick links, Linear-style.
 */
export default function TeamOverview() {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const { orgId, teamId } = useParams<{ orgId: string; teamId: string }>();
   const { data: team, isLoading, isError, error, refetch } = useTeam(teamId);

   if (isError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.team')}
            error={error}
            onRetry={() => refetch()}
         />
      );
   }

   if (isLoading || !team) {
      return (
         <div className="w-full max-w-5xl mx-auto px-8 py-10 space-y-4">
            <Skeleton className="h-12 w-64" />
            <Skeleton className="h-4 w-full max-w-md" />
         </div>
      );
   }

   const goToLinks = [
      {
         label: tCommon('teamSettings'),
         icon: Settings,
         href: `/${orgId}/settings/teams/${team.id}`,
      },
      { label: tCommon('issues2'), icon: CopyMinus, href: `/${orgId}/team/${team.id}/all` },
      {
         label: tCommon('cycles'),
         icon: RiDonutChartFill,
         href: `/${orgId}/team/${team.id}/cycles`,
      },
      { label: tCommon('projects'), icon: Box, href: `/${orgId}/projects` },
      { label: tCommon('views'), icon: Layers, href: `/${orgId}/team/${team.id}/views` },
   ];

   return (
      <div className="w-full max-w-5xl mx-auto px-8 py-10 flex flex-col lg:flex-row gap-12">
         {/* Main column */}
         <div className="flex-1 min-w-0">
            <div className="flex items-center gap-4">
               <div className="inline-flex size-12 bg-muted/50 items-center justify-center rounded-lg text-2xl shrink-0">
                  {team.icon}
               </div>
               <h1 className="text-3xl font-semibold">{team.name}</h1>
            </div>

            <p className="mt-4 text-muted-foreground">
               {team.description?.trim() || t('noDescriptionSetForThis')}
            </p>
         </div>

         {/* Side column */}
         <div className="w-full lg:w-60 shrink-0">
            <h3 className="text-sm font-medium text-muted-foreground">{tCommon('members')}</h3>
            <Link
               href={`/${orgId}/team/${team.id}/members`}
               className="mt-2 flex items-center gap-2 hover:opacity-80"
            >
               <div className="flex -space-x-1.5">
                  {team.members.slice(0, 4).map((member) => (
                     <Avatar key={member.id} className="size-5 ring-2 ring-background">
                        <AvatarImage src={member.avatarUrl} alt={member.name} />
                        <AvatarFallback>{member.name[0]}</AvatarFallback>
                     </Avatar>
                  ))}
               </div>
               <span className="text-sm text-muted-foreground">{team.members.length}</span>
            </Link>

            <h3 className="text-sm font-medium text-muted-foreground mt-8">{t('goTo')}</h3>
            <div className="mt-2 flex flex-col">
               {goToLinks.map((link) => (
                  <Link
                     key={link.label}
                     href={link.href}
                     className="flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-md hover:bg-sidebar/50 text-sm"
                  >
                     <link.icon className="size-4 text-muted-foreground" />
                     {link.label}
                  </Link>
               ))}
            </div>
         </div>
      </div>
   );
}
