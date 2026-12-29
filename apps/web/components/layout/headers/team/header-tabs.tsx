'use client';

import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'use-intl';

const TEAM_TABS = [
   { labelKey: 'overview', segment: 'overview' },
   { labelKey: 'members', segment: 'members' },
] as const;

export default function HeaderTabs() {
   const t = useTranslations('layout');
   const { orgId, teamId } = useParams<{ orgId: string; teamId: string }>();
   const pathname = usePathname();

   return (
      <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10">
         <div className="flex items-center gap-1">
            {TEAM_TABS.map((tab) => {
               const href = `/${orgId}/team/${teamId}/${tab.segment}`;
               const isActive = pathname === href;
               return (
                  <Link
                     key={tab.segment}
                     href={href}
                     className={cn(
                        'px-2.5 h-7 inline-flex items-center rounded-full border text-xs font-medium transition-colors',
                        isActive
                           ? 'bg-foreground/10 text-foreground border-border'
                           : 'bg-foreground/5 border-transparent text-muted-foreground hover:text-foreground hover:bg-foreground/10'
                     )}
                  >
                     {t(tab.labelKey)}
                  </Link>
               );
            })}
         </div>
      </div>
   );
}
