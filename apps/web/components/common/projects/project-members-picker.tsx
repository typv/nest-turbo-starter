'use client';

import { useProjectMembers, useUpdateProjectMembers } from '@/hooks/queries/use-projects-query';
import { useMembers } from '@/hooks/queries/use-members-query';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
   Command,
   CommandEmpty,
   CommandInput,
   CommandItem,
   CommandList,
} from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Check, UserPlus } from 'lucide-react';
import { useState } from 'react';
import QueryErrorState from '@/components/common/query-error-state';
import { useTranslations } from 'use-intl';

interface ProjectMembersPickerProps {
   projectId: string;
   /** Without it the picker only lists the members. */
   canManage?: boolean;
   /** Hides the text label on small screens. */
   compact?: boolean;
}

/** Persisted multi-member picker for a project, scoped by the active workspace. */
export function ProjectMembersPicker({
   projectId,
   canManage = false,
   compact = false,
}: ProjectMembersPickerProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('projects');

   const [open, setOpen] = useState(false);
   const projectMembersQuery = useProjectMembers(projectId);
   const workspaceMembersQuery = useMembers();
   const { data: persistedMembers = [] } = projectMembersQuery;
   const { data: workspaceMembers = [] } = workspaceMembersQuery;
   const membersError = projectMembersQuery.isError || workspaceMembersQuery.isError;
   const failedQuery = projectMembersQuery.isError ? projectMembersQuery : workspaceMembersQuery;
   const updateMembersMutation = useUpdateProjectMembers();
   const selectedMembers = persistedMembers;
   const selectedIds = new Set(selectedMembers.map((member) => member.id));
   const listedMembers = canManage ? workspaceMembers : selectedMembers;
   const labelClass = cn('whitespace-nowrap', compact && 'hidden sm:inline');

   const toggleMember = (memberId: string) => {
      const memberIds = selectedIds.has(memberId)
         ? selectedMembers.filter((member) => member.id !== memberId).map((member) => member.id)
         : [...selectedMembers.map((member) => member.id), memberId];
      updateMembersMutation.mutate({ projectId, memberIds });
   };

   return (
      <Popover open={open} onOpenChange={setOpen}>
         <PopoverTrigger asChild>
            <Button
               type="button"
               variant="ghost"
               size="xs"
               className="h-7 px-1.5 gap-1.5 text-left font-normal"
               aria-label={canManage ? t('editProjectMembers') : t('viewProjectMembers')}
               disabled={membersError}
               title={membersError ? t('projectMembersAreUnavailable') : undefined}
            >
               {membersError ? (
                  <span className="text-destructive">{t('membersUnavailable')}</span>
               ) : selectedMembers.length > 0 ? (
                  <>
                     <span className="flex -space-x-1.5">
                        {selectedMembers.slice(0, 3).map((member) => (
                           <Avatar key={member.id} className="size-5 border-2 border-container">
                              <AvatarImage src={member.avatarUrl} alt={member.name} />
                              <AvatarFallback>{member.name.charAt(0)}</AvatarFallback>
                           </Avatar>
                        ))}
                     </span>
                     <span className={labelClass}>
                        {selectedMembers.length}{' '}
                        {selectedMembers.length === 1 ? t('member2') : t('members')}
                     </span>
                  </>
               ) : (
                  <>
                     <UserPlus className="size-3.5" />
                     <span className={labelClass}>
                        {canManage ? t('addMembers') : t('noMembers')}
                     </span>
                  </>
               )}
            </Button>
         </PopoverTrigger>
         <PopoverContent align="end" className="w-72 p-0">
            <Command>
               <CommandInput
                  placeholder={canManage ? t('searchWorkspaceMembers') : t('searchProjectMembers')}
               />
               <CommandList>
                  {membersError ? (
                     <QueryErrorState
                        subject={tCatalog('subject.projectMembers')}
                        error={failedQuery.error}
                        compact
                        onRetry={() => void failedQuery.refetch()}
                     />
                  ) : (
                     <CommandEmpty>{t('noMembersFound')}</CommandEmpty>
                  )}
                  {listedMembers.map((member) => {
                     const selected = selectedIds.has(member.id);
                     return (
                        <CommandItem
                           key={member.id}
                           value={`${member.name} ${member.email}`}
                           disabled={updateMembersMutation.isPending}
                           onSelect={canManage ? () => toggleMember(member.id) : undefined}
                        >
                           <Avatar className="size-5">
                              <AvatarImage src={member.avatarUrl} alt={member.name} />
                              <AvatarFallback>{member.name.charAt(0)}</AvatarFallback>
                           </Avatar>
                           <span className="min-w-0 flex-1 truncate">{member.name}</span>
                           {canManage && selected && <Check className="size-4 text-primary" />}
                        </CommandItem>
                     );
                  })}
               </CommandList>
            </Command>
            <p className="border-t px-3 py-2 text-xs text-muted-foreground">
               {canManage
                  ? t('membersCanOpenThePrivate')
                  : t('onlyTheProjectLeadAndWorkspaceAdmins')}
            </p>
         </PopoverContent>
      </Popover>
   );
}
