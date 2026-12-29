'use client';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuLabel,
   DropdownMenuSeparator,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { memberStatusColors } from '@/lib/member-status';
import type { User } from '@/mock-data/users';
import { useMembers } from '@/hooks/queries/use-members-query';
import { useUpdateIssue } from '@/hooks/queries/use-issues-query';
import { CheckIcon, CircleUserRound, Send, UserIcon } from 'lucide-react';
import { useState, useEffect } from 'react';
import QueryErrorState from '@/components/common/query-error-state';
import { useTranslations } from 'use-intl';

interface AssigneeUserProps {
   user: User | null;
   issueIdentifier?: string;
}

export function AssigneeUser({ user, issueIdentifier }: AssigneeUserProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const [open, setOpen] = useState(false);
   const [currentAssignee, setCurrentAssignee] = useState<User | null>(user);
   const membersQuery = useMembers();
   const { data: members = [] } = membersQuery;
   const updateIssueMutation = useUpdateIssue();

   const persistAssignee = (assignee: User | null) => {
      if (!issueIdentifier) return;
      updateIssueMutation.mutate({
         identifier: issueIdentifier,
         data: { assigneeId: assignee?.id ?? null },
      });
   };

   useEffect(() => {
      setCurrentAssignee(user);
   }, [user]);

   const renderAvatar = () => {
      if (currentAssignee) {
         return (
            <Avatar className="size-6 shrink-0">
               <AvatarImage src={currentAssignee.avatarUrl} alt={currentAssignee.name} />
               <AvatarFallback>{currentAssignee.name[0]}</AvatarFallback>
            </Avatar>
         );
      } else {
         return (
            <div className="size-6 flex items-center justify-center">
               <CircleUserRound className="size-5 text-zinc-600" />
            </div>
         );
      }
   };

   return (
      <DropdownMenu open={open} onOpenChange={setOpen}>
         <DropdownMenuTrigger asChild>
            <button className="relative w-fit focus:outline-none">
               {renderAvatar()}
               {currentAssignee && (
                  <span
                     className="border-background absolute -end-0.5 -bottom-0.5 size-2.5 rounded-full border-2"
                     style={{ backgroundColor: memberStatusColors[currentAssignee.status] }}
                  >
                     <span className="sr-only">
                        {tCatalog(`presence.${currentAssignee.status}`)}
                     </span>
                  </span>
               )}
            </button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="start" className="w-[206px]">
            {membersQuery.isError ? (
               <QueryErrorState
                  subject={tCatalog('subject.assignees')}
                  error={membersQuery.error}
                  compact
                  onRetry={() => void membersQuery.refetch()}
               />
            ) : (
               <>
                  <DropdownMenuLabel>{t('assignTo')}</DropdownMenuLabel>
                  <DropdownMenuItem
                     onClick={(e) => {
                        e.stopPropagation();
                        setCurrentAssignee(null);
                        persistAssignee(null);
                        setOpen(false);
                     }}
                  >
                     <div className="flex items-center gap-2">
                        <UserIcon className="h-5 w-5" />
                        <span>{tCommon('noAssignee')}</span>
                     </div>
                     {!currentAssignee && <CheckIcon className="ml-auto h-4 w-4" />}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {members.map((user) => (
                     <DropdownMenuItem
                        key={user.id}
                        onClick={(e) => {
                           e.stopPropagation();
                           const nextAssignee = user as unknown as User;
                           setCurrentAssignee(nextAssignee);
                           persistAssignee(nextAssignee);
                           setOpen(false);
                        }}
                     >
                        <div className="flex items-center gap-2">
                           <Avatar className="h-5 w-5">
                              <AvatarImage src={user.avatarUrl} alt={user.name} />
                              <AvatarFallback>{user.name[0]}</AvatarFallback>
                           </Avatar>
                           <span>{user.name}</span>
                        </div>
                        {currentAssignee?.id === user.id && (
                           <CheckIcon className="ml-auto h-4 w-4" />
                        )}
                     </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>{t('newUser')}</DropdownMenuLabel>
                  <DropdownMenuItem>
                     <div className="flex items-center gap-2">
                        <Send className="h-4 w-4" />
                        <span>{t('inviteAndAssign')}</span>
                     </div>
                  </DropdownMenuItem>
               </>
            )}
         </DropdownMenuContent>
      </DropdownMenu>
   );
}
