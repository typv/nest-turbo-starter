'use client';

import { Button } from '@/components/ui/button';
import {
   Command,
   CommandEmpty,
   CommandGroup,
   CommandInput,
   CommandItem,
   CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { User } from '@/mock-data/users';
import { useMembers } from '@/hooks/queries/use-members-query';
import { CheckIcon } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useEffect, useId, useState } from 'react';
import QueryErrorState from '@/components/common/query-error-state';
import { useTranslations } from 'use-intl';

interface LeadSelectorProps {
   lead?: User | null;
   onLeadChange?: (userId: string) => void;
   /** Shows the lead without letting the viewer change it. */
   readOnly?: boolean;
}

export function LeadSelector({ lead, onLeadChange, readOnly = false }: LeadSelectorProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const id = useId();
   const [open, setOpen] = useState<boolean>(false);
   const [value, setValue] = useState<string>(lead?.id ?? '');
   const usersQuery = useMembers();
   const { data: users = [] } = usersQuery;

   useEffect(() => {
      setValue(lead?.id ?? '');
   }, [lead?.id]);

   const handleLeadChange = (userId: string) => {
      setValue(userId);
      setOpen(false);

      if (onLeadChange) {
         onLeadChange(userId);
      }
   };

   if (readOnly) {
      return (
         <span
            className="inline-flex items-center h-7 px-2 text-xs"
            title={t('onlyTheProjectLeadAnd')}
         >
            {lead ? (
               <>
                  <Avatar className="size-5 mr-2">
                     <AvatarImage src={lead.avatarUrl} alt={lead.name} />
                     <AvatarFallback>{lead.name.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <span className="hidden md:inline">{lead.name}</span>
               </>
            ) : (
               <span className="text-muted-foreground">{tCommon('noLead')}</span>
            )}
         </span>
      );
   }

   return (
      <div>
         <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
               <Button
                  id={id}
                  className="flex items-center justify-center gap-1 h-7 px-2"
                  size="sm"
                  variant="ghost"
                  role="combobox"
                  aria-expanded={open}
               >
                  {(() => {
                     const selectedUser = users.find((user) => user.id === value);
                     if (selectedUser) {
                        return (
                           <>
                              <Avatar className="size-5 mr-1">
                                 <AvatarImage
                                    src={selectedUser.avatarUrl}
                                    alt={selectedUser.name}
                                 />
                                 <AvatarFallback>{selectedUser.name.charAt(0)}</AvatarFallback>
                              </Avatar>
                              <span className="text-xs hidden md:inline">{selectedUser.name}</span>
                           </>
                        );
                     }
                     return null;
                  })()}
               </Button>
            </PopoverTrigger>
            <PopoverContent className="border-input w-48 p-0" align="start">
               {usersQuery.isError ? (
                  <QueryErrorState
                     subject={tCatalog('subject.projectLeads')}
                     error={usersQuery.error}
                     compact
                     onRetry={() => void usersQuery.refetch()}
                  />
               ) : (
                  <>
                     <Command>
                        <CommandInput placeholder={t('setLead')} />
                        <CommandList>
                           <CommandEmpty>{t('noUserFound')}</CommandEmpty>
                           <CommandGroup>
                              {users.map((user) => (
                                 <CommandItem
                                    key={user.id}
                                    value={user.id}
                                    onSelect={handleLeadChange}
                                    className="flex items-center justify-between"
                                 >
                                    <div className="flex items-center gap-2">
                                       <Avatar className="size-5">
                                          <AvatarImage src={user.avatarUrl} alt={user.name} />
                                          <AvatarFallback>{user.name.charAt(0)}</AvatarFallback>
                                       </Avatar>
                                       <span className="text-xs">{user.name}</span>
                                    </div>
                                    {value === user.id && (
                                       <CheckIcon size={14} className="ml-auto" />
                                    )}
                                 </CommandItem>
                              ))}
                           </CommandGroup>
                        </CommandList>
                     </Command>
                  </>
               )}
            </PopoverContent>
         </Popover>
      </div>
   );
}
