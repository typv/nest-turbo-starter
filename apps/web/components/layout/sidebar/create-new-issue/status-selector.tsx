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
import { useIssuesStore } from '@/store/issues-store';
import { Status } from '@/lib/workflow-status';
import { CheckIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useIssueStatuses } from '@/hooks/queries/use-issue-statuses-query';
import { workflowStatuses } from '@/lib/issue-statuses';
import { useTranslations } from 'use-intl';

interface StatusSelectorProps {
   status: Status;
   teamId?: string;
   onOpenChange?: (open: boolean) => void;
   onInteractionStart?: () => void;
   onChange: (status: Status) => void;
}

export function StatusSelector({
   status,
   teamId,
   onOpenChange,
   onInteractionStart,
   onChange,
}: StatusSelectorProps) {
   const t = useTranslations('layout');
   const tCommon = useTranslations('common');

   const id = useId();
   const [open, setOpen] = useState<boolean>(false);
   const [value, setValue] = useState<string>(status.id);

   const { filterByStatus } = useIssuesStore();
   const { data: statusRecords } = useIssueStatuses(teamId);
   const allStatus = workflowStatuses(statusRecords);

   useEffect(() => {
      setValue(status.id);
   }, [status.id]);

   const handleStatusChange = (statusId: string) => {
      setValue(statusId);
      setOpen(false);

      const newStatus = allStatus.find((s) => s.id === statusId);
      if (newStatus) {
         onChange(newStatus);
      }
   };

   return (
      <div className="*:not-first:mt-2">
         <Popover
            modal
            open={open}
            onOpenChange={(nextOpen) => {
               setOpen(nextOpen);
               onOpenChange?.(nextOpen);
            }}
         >
            <PopoverTrigger asChild>
               <Button
                  id={id}
                  className="flex items-center justify-center"
                  size="xs"
                  variant="secondary"
                  role="combobox"
                  aria-expanded={open}
               >
                  {(() => {
                     const selectedItem = allStatus.find((item) => item.id === value);
                     if (selectedItem) {
                        const Icon = selectedItem.icon;
                        return <Icon />;
                     }
                     return null;
                  })()}
                  <span>{value ? allStatus.find((s) => s.id === value)?.name : t('toDo')}</span>
               </Button>
            </PopoverTrigger>
            <PopoverContent
               className="border-input w-full min-w-[var(--radix-popper-anchor-width)] p-0"
               align="start"
               onPointerDownCapture={() => onInteractionStart?.()}
            >
               <Command>
                  <CommandInput placeholder={tCommon('setStatus')} />
                  <CommandList>
                     <CommandEmpty>{tCommon('noStatusFound')}</CommandEmpty>
                     <CommandGroup>
                        {allStatus.map((item) => (
                           <CommandItem
                              key={item.id}
                              value={item.id}
                              onSelect={() => handleStatusChange(item.id)}
                              className="flex items-center justify-between"
                           >
                              <div className="flex items-center gap-2">
                                 <item.icon />
                                 {item.name}
                              </div>
                              {value === item.id && <CheckIcon size={16} className="ml-auto" />}
                              <span className="text-muted-foreground text-xs">
                                 {filterByStatus(item.id).length}
                              </span>
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  </CommandList>
               </Command>
            </PopoverContent>
         </Popover>
      </div>
   );
}
