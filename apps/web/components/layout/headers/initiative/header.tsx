'use client';

import { SidebarTrigger } from '@/components/ui/sidebar';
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
import { cn } from '@/lib/utils';
import { EditInitiativeDialog } from '@/components/common/initiatives/edit-initiative-dialog';
import { useDeleteInitiative, useInitiatives } from '@/hooks/queries/use-initiatives-query';
import { ChevronRight, MoreHorizontal, Star, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import QueryErrorState from '@/components/common/query-error-state';
import { useTranslations } from 'use-intl';

const TABS = ['overview', 'activity', 'projects'] as const;

export default function Header() {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('layout');
   const tCommon = useTranslations('common');

   const { orgId, initiativeId } = useParams<{ orgId: string; initiativeId: string }>();
   const { data: initiatives = [], error, refetch } = useInitiatives();
   const initiative = initiatives.find((i) => i.id === initiativeId);
   const deleteInitiativeMutation = useDeleteInitiative();
   const router = useRouter();
   const [isEditOpen, setIsEditOpen] = useState(false);
   const [tab, setTab] = useQueryState('tab', parseAsStringLiteral(TABS).withDefault('overview'));

   if (error) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.initiative')}
            error={error}
            onRetry={() => refetch()}
            compact
         />
      );
   }
   if (!initiative) return null;

   return (
      <div className="w-full flex flex-col">
         <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10">
            <div className="flex items-center gap-2 min-w-0">
               <SidebarTrigger />
               <Link
                  href={`/${orgId}/initiatives`}
                  className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors shrink-0"
               >
                  {tCommon('initiatives')}
               </Link>
               <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
               <span className="inline-flex size-5 items-center justify-center rounded bg-muted/50 text-xs shrink-0">
                  {initiative.icon}
               </span>
               <span className="text-sm font-medium truncate">{initiative.name}</span>
               <Star className="size-3.5 text-muted-foreground shrink-0 ml-1" />
               <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                     <button
                        type="button"
                        aria-label={t('initiativeActions')}
                        className="inline-flex items-center justify-center size-6 rounded hover:bg-accent text-muted-foreground"
                     >
                        <MoreHorizontal className="size-3.5 shrink-0" />
                     </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                     <DropdownMenuItem onSelect={() => setIsEditOpen(true)}>
                        {tCommon('editInitiative')}
                     </DropdownMenuItem>
                     <AlertDialog>
                        <AlertDialogTrigger asChild>
                           <DropdownMenuItem onSelect={(event) => event.preventDefault()}>
                              <Trash2 className="size-3.5" />
                              {t('deleteInitiative')}
                           </DropdownMenuItem>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                           <AlertDialogHeader>
                              <AlertDialogTitle>
                                 {t('deleteName', { name: initiative.name })}
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                 {t('linkedProjectsWillRemainBut')}
                              </AlertDialogDescription>
                           </AlertDialogHeader>
                           <AlertDialogFooter>
                              <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
                              <AlertDialogAction
                                 onClick={() =>
                                    deleteInitiativeMutation.mutate(initiative.id, {
                                       onSuccess: () => router.push(`/${orgId}/initiatives`),
                                    })
                                 }
                              >
                                 {t('deleteInitiative')}
                              </AlertDialogAction>
                           </AlertDialogFooter>
                        </AlertDialogContent>
                     </AlertDialog>
                  </DropdownMenuContent>
               </DropdownMenu>
               <EditInitiativeDialog
                  initiative={initiative}
                  open={isEditOpen}
                  onOpenChange={setIsEditOpen}
               />
            </div>
         </div>
         <div className="w-full flex items-center border-b py-1.5 px-6 h-10 gap-1.5">
            {TABS.map((candidate) => (
               <button
                  key={candidate}
                  onClick={() => setTab(candidate)}
                  className={cn(
                     'px-2.5 py-1 rounded-md border text-xs font-medium transition-colors',
                     tab === candidate
                        ? 'bg-accent border-transparent'
                        : 'text-muted-foreground hover:bg-accent/50'
                  )}
               >
                  {tCatalog(`tab.${candidate}`)}
               </button>
            ))}
         </div>
      </div>
   );
}
