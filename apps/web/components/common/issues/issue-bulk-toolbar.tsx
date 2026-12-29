'use client';

import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { priorities } from '@/lib/priority-catalog';
import type { Status } from '@/lib/workflow-status';
import type { Member } from '@/services/members.service';
import { ChevronDown, LoaderCircle, RotateCw, UserRound, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';

interface IssueBulkToolbarProps {
   selectedCount: number;
   isPending: boolean;
   onPriorityChange: (priorityId: string) => void;
   assignees: Member[];
   assigneesLoading: boolean;
   assigneesError: boolean;
   onAssigneeChange: (assigneeId: string | null) => void;
   onRetryAssignees: () => void;
   statuses?: Status[];
   onStatusChange?: (statusId: string) => void;
   onClear: () => void;
}

export function IssueBulkToolbar({
   selectedCount,
   isPending,
   onPriorityChange,
   assignees,
   assigneesLoading,
   assigneesError,
   onAssigneeChange,
   onRetryAssignees,
   statuses = [],
   onStatusChange,
   onClear,
}: IssueBulkToolbarProps) {
   const { priorityLabel } = useCatalogLabels();
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const [priorityMenuOpen, setPriorityMenuOpen] = useState(false);
   const [assigneeMenuOpen, setAssigneeMenuOpen] = useState(false);
   const [statusMenuOpen, setStatusMenuOpen] = useState(false);

   if (selectedCount === 0) return null;

   return (
      <div
         role="toolbar"
         aria-label={t('selectedIssueActions')}
         className="absolute bottom-4 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-lg border bg-background/95 p-2 shadow-lg backdrop-blur"
      >
         <span aria-live="polite" className="whitespace-nowrap px-2 text-sm font-medium">
            {t('selectedCountSelected', { selectedCount })}
         </span>
         <Popover open={priorityMenuOpen} onOpenChange={setPriorityMenuOpen}>
            <PopoverTrigger asChild>
               <Button variant="secondary" size="sm" disabled={isPending}>
                  {isPending ? (
                     <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  {t('setPriority')}
                  <ChevronDown className="size-3.5" aria-hidden="true" />
               </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-48 p-1">
               <Command>
                  <CommandList>
                     <CommandGroup>
                        {priorities.map((priority) => (
                           <CommandItem
                              key={priority.id}
                              value={priority.id}
                              onSelect={(priorityId) => {
                                 setPriorityMenuOpen(false);
                                 onPriorityChange(priorityId);
                              }}
                           >
                              <priority.icon className="size-4" aria-hidden="true" />
                              <span>{priorityLabel(priority)}</span>
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  </CommandList>
               </Command>
            </PopoverContent>
         </Popover>
         <Popover open={assigneeMenuOpen} onOpenChange={setAssigneeMenuOpen}>
            <PopoverTrigger asChild>
               <Button variant="secondary" size="sm" disabled={isPending}>
                  {t('setAssignee')}
                  <ChevronDown className="size-3.5" aria-hidden="true" />
               </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 p-1">
               <Command>
                  <CommandList>
                     <CommandGroup>
                        <CommandItem
                           value="no assignee"
                           onSelect={() => {
                              setAssigneeMenuOpen(false);
                              onAssigneeChange(null);
                           }}
                        >
                           <UserRound className="size-4" aria-hidden="true" />
                           <span>{tCommon('noAssignee')}</span>
                        </CommandItem>
                     </CommandGroup>
                     {assigneesLoading ? (
                        <CommandGroup>
                           <CommandItem disabled>{t('loadingAssignees')}</CommandItem>
                        </CommandGroup>
                     ) : assigneesError ? (
                        <CommandGroup>
                           <CommandItem disabled>{t('assigneesUnavailable')}</CommandItem>
                           <CommandItem value="retry assignee options" onSelect={onRetryAssignees}>
                              <RotateCw className="size-4" aria-hidden="true" />
                              <span>{t('retryAssignees')}</span>
                           </CommandItem>
                        </CommandGroup>
                     ) : assignees.length > 0 ? (
                        <CommandGroup>
                           {assignees.map((assignee) => (
                              <CommandItem
                                 key={assignee.id}
                                 value={`${assignee.name} ${assignee.id}`}
                                 onSelect={() => {
                                    setAssigneeMenuOpen(false);
                                    onAssigneeChange(assignee.id);
                                 }}
                              >
                                 <Avatar className="size-5">
                                    <AvatarImage src={assignee.avatarUrl} alt="" />
                                    <AvatarFallback>{assignee.name[0] ?? '?'}</AvatarFallback>
                                 </Avatar>
                                 <span>{assignee.name}</span>
                              </CommandItem>
                           ))}
                        </CommandGroup>
                     ) : (
                        <CommandGroup>
                           <CommandItem disabled>{t('noWorkspaceMembersAvailable')}</CommandItem>
                        </CommandGroup>
                     )}
                  </CommandList>
               </Command>
            </PopoverContent>
         </Popover>
         {statuses.length > 0 && onStatusChange ? (
            <Popover open={statusMenuOpen} onOpenChange={setStatusMenuOpen}>
               <PopoverTrigger asChild>
                  <Button variant="secondary" size="sm" disabled={isPending}>
                     {t('setStatus')}
                     <ChevronDown className="size-3.5" aria-hidden="true" />
                  </Button>
               </PopoverTrigger>
               <PopoverContent align="start" className="w-56 p-1">
                  <Command>
                     <CommandList>
                        <CommandGroup>
                           {statuses.map((status) => (
                              <CommandItem
                                 key={`${status.teamId}:${status.id}`}
                                 value={status.name}
                                 onSelect={() => {
                                    setStatusMenuOpen(false);
                                    onStatusChange(status.id);
                                 }}
                              >
                                 <status.icon />
                                 <span>{status.name}</span>
                              </CommandItem>
                           ))}
                        </CommandGroup>
                     </CommandList>
                  </Command>
               </PopoverContent>
            </Popover>
         ) : null}
         <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={onClear}
            disabled={isPending}
            aria-label={t('clearSelectedIssues')}
         >
            <X className="size-4" aria-hidden="true" />
         </Button>
      </div>
   );
}
