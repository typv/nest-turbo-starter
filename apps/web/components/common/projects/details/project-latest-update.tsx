'use client';

import { ContentBlocks } from '@/components/common/issues/details/content-blocks';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useFormatters } from '@/i18n/use-formatters';
import { projectUpdateHealthColor } from '@/lib/project-health';
import type { ProjectUpdate } from '@/mock-data/project-details';
import { parseISO } from 'date-fns';
import { PenLine } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'use-intl';

interface ProjectLatestUpdateProps {
   updates: ProjectUpdate[];
   activityHref: string;
}

/** Overview card for the newest project update, or a prompt to write the first one. */
export function ProjectLatestUpdate({ updates, activityHref }: ProjectLatestUpdateProps) {
   const t = useTranslations('projects');
   const tCatalog = useTranslations('catalog');
   const { formatDate } = useFormatters();

   const latest = updates.reduce<ProjectUpdate | undefined>(
      (newest, update) => (!newest || update.date > newest.date ? update : newest),
      undefined
   );

   if (!latest) {
      return (
         <Link
            href={activityHref}
            className="flex items-center justify-center gap-2 border rounded-lg py-4 text-sm text-muted-foreground hover:text-foreground hover:bg-foreground/[0.03] transition-colors"
         >
            <PenLine className="size-4" />
            {t('writeFirstProjectUpdate')}
         </Link>
      );
   }

   return (
      <section className="border rounded-lg bg-foreground/[0.02]">
         <div className="flex items-center justify-between px-4 h-10 text-sm">
            <span className="text-muted-foreground font-medium">{t('latestUpdate')}</span>
            <Link
               href={activityHref}
               className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
               <PenLine className="size-3.5" />
               {t('update2')}
            </Link>
         </div>
         <div className="px-4 pb-4">
            <div className="flex items-center gap-2 text-xs">
               <span
                  className="inline-flex items-center gap-1.5 font-medium"
                  style={{ color: projectUpdateHealthColor[latest.health] }}
               >
                  <span
                     className="size-2 rounded-full"
                     style={{ backgroundColor: projectUpdateHealthColor[latest.health] }}
                  />
                  {tCatalog(`health.${latest.health}`)}
               </span>
               {latest.author && (
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                     <Avatar className="size-4">
                        <AvatarImage src={latest.author.avatarUrl} alt={latest.author.name} />
                        <AvatarFallback className="text-[9px]">
                           {latest.author.name[0]}
                        </AvatarFallback>
                     </Avatar>
                     {latest.author.name}
                  </span>
               )}
               <span className="text-muted-foreground">
                  {formatDate(parseISO(latest.date), 'MMM d, yyyy')}
               </span>
            </div>
            <div className="mt-3 text-sm">
               <ContentBlocks blocks={latest.blocks} />
            </div>
         </div>
      </section>
   );
}
