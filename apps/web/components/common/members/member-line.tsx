'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import type { Member } from '@/services/members.service';
import { parseISO } from 'date-fns';
import { SquareUser } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { FormatDate } from '@/i18n/format';
import { useFormatters } from '@/i18n/use-formatters';
import { usePresenceStore } from '@/store/presence-store';
import { useTranslations } from 'use-intl';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';

interface MemberLineProps {
   user: Member;
}

const joinedLabel = (iso: string | undefined, formatDate: FormatDate) => {
   if (!iso) return null;
   const date = parseISO(iso);
   if (Number.isNaN(date.getTime())) return null;
   return date.getFullYear() === new Date().getFullYear()
      ? formatDate(date, 'MMM d')
      : formatDate(date, 'MMM yyyy');
};

export default function MemberLine({ user }: MemberLineProps) {
   const { roleLabel } = useCatalogLabels();
   const t = useTranslations('workspace');
   const { formatDate } = useFormatters();

   const { orgId } = useParams<{ orgId: string }>();
   const isApplication = user.role === 'Application';
   const teamIds = user.teamIds ?? [];
   const liveStatus = usePresenceStore((state) => state.getStatus(user.id, user.status));

   return (
      <Link
         href={`/${orgId}/profiles/${user.id}`}
         className="w-full flex items-center py-2.5 px-6 border-b hover:bg-sidebar/50 border-muted-foreground/5 text-sm last:border-b-0"
      >
         {/* Name */}
         <div className="flex-1 min-w-0 flex items-center gap-2.5">
            <Avatar className="size-8 shrink-0">
               <AvatarImage src={user.avatarUrl} alt={user.name} />
               <AvatarFallback>{user.name[0]}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col items-start overflow-hidden">
               <span className="font-medium truncate w-full">{user.name}</span>
               <span className="text-xs text-muted-foreground truncate w-full">{user.email}</span>
            </div>
         </div>

         {/* Status (role) */}
         <div className="w-[110px] shrink-0">
            {isApplication ? (
               <span className="text-xs text-muted-foreground">{t('application')}</span>
            ) : (
               <span
                  className={cn(
                     'inline-flex items-center text-xs border rounded-md px-1.5 py-0.5',
                     user.role === 'Owner' || user.role === 'Admin'
                        ? 'text-indigo-500 dark:text-indigo-400 border-indigo-500/30 bg-indigo-500/5'
                        : 'text-muted-foreground'
                  )}
               >
                  {roleLabel(user.role)}
               </span>
            )}
         </div>

         {/* Joined */}
         <div className="hidden lg:block w-[100px] shrink-0 text-xs text-muted-foreground">
            {joinedLabel(user.joinedDate, formatDate) ?? t('memberJoinedUnknown')}
         </div>

         {/* Teams */}
         <div className="hidden md:flex w-[170px] shrink-0 items-center gap-1.5 text-xs text-muted-foreground min-w-0">
            {teamIds.length > 0 && (
               <>
                  <SquareUser className="size-3.5 shrink-0" />
                  <span className="truncate">
                     {teamIds.slice(0, 2).join(', ')}
                     {teamIds.length > 2 && ` +${teamIds.length - 2}`}
                  </span>
               </>
            )}
         </div>

         {/* Last seen (Linear only shows currently-online members) */}
         <div className="hidden sm:flex w-[90px] shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
            {!isApplication && liveStatus === 'online' && (
               <>
                  <span className="size-1.5 rounded-full bg-[#00cc66]" />
                  {t('online')}
               </>
            )}
            {!isApplication && liveStatus === 'away' && (
               <>
                  <span className="size-1.5 rounded-full bg-[#ffcc00]" />
                  {t('away')}
               </>
            )}
         </div>
      </Link>
   );
}
