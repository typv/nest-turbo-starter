'use client';

import { CircleDot, RefreshCw, FolderKanban, Map, Inbox } from 'lucide-react';

import { Reveal } from '@/components/marketing/reveal';
import { useTranslations } from 'use-intl';

const features = [
   {
      icon: CircleDot,
      titleKey: 'issueTracking',
      descriptionKey: 'createTriageAndPrioritizeIssues',
   },
   {
      icon: RefreshCw,
      titleKey: 'cycles',
      descriptionKey: 'planFocusedSprintsWithAutomatic',
   },
   {
      icon: FolderKanban,
      titleKey: 'projects',
      descriptionKey: 'groupRelatedIssuesIntoProjects',
   },
   {
      icon: Map,
      titleKey: 'initiatives',
      descriptionKey: 'rollUpProjectsAcrossTeams',
   },
   {
      icon: Inbox,
      titleKey: 'unifiedInbox',
      descriptionKey: 'mentionsAssignmentsAndStatusChanges',
   },
] as const;

export function FeaturesSection() {
   const t = useTranslations('marketing');

   return (
      <section id="features" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
         <Reveal className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
               {t('everythingYourTeamNeedsTo')}
            </h2>
            <p className="mt-4 text-muted-foreground">{t('oneWorkspaceForPlanningTracking')}</p>
         </Reveal>

         <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, index) => (
               <Reveal key={t(feature.titleKey)} delay={(index % 3) * 0.08}>
                  <div className="h-full rounded-xl border border-border/60 bg-card/60 p-6 transition-colors hover:border-border">
                     <div className="flex size-10 items-center justify-center rounded-lg bg-gradient-to-tr from-orange-600/15 to-amber-500/15 text-orange-500">
                        <feature.icon className="size-5" />
                     </div>
                     <h3 className="mt-4 text-sm font-semibold">{t(feature.titleKey)}</h3>
                     <p className="mt-1.5 text-sm text-muted-foreground">
                        {t(feature.descriptionKey)}
                     </p>
                  </div>
               </Reveal>
            ))}
         </div>
      </section>
   );
}
