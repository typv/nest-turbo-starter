'use client';

import QueryErrorState from '@/components/common/query-error-state';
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
import { useProjectDetail } from '@/hooks/queries/use-projects-query';
import { CheckIcon, ChevronDown, Diamond } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslations } from 'use-intl';

interface MilestoneSelectorProps {
   projectId: string;
   value?: string | null;
   onOpenChange?: (open: boolean) => void;
   onInteractionStart?: () => void;
   onChange: (milestone: string | undefined) => void;
}

/** Choose a project-owned milestone or explicitly clear the issue's milestone. */
export function MilestoneSelector({
   projectId,
   value,
   onOpenChange,
   onInteractionStart,
   onChange,
}: MilestoneSelectorProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const id = useId();
   const [open, setOpen] = useState(false);
   const projectDetailQuery = useProjectDetail(projectId, Boolean(projectId));
   const milestones = projectDetailQuery.data?.milestones ?? [];
   const selectedMilestone = milestones.find((milestone) => milestone.name === value);

   const handleOpenChange = (nextOpen: boolean) => {
      setOpen(nextOpen);
      onOpenChange?.(nextOpen);
   };

   const choose = (milestone: string | undefined) => {
      onChange(milestone);
      handleOpenChange(false);
   };

   return (
      <Popover modal open={open} onOpenChange={handleOpenChange}>
         <PopoverTrigger asChild>
            <Button
               id={id}
               type="button"
               size="sm"
               variant="ghost"
               role="combobox"
               aria-expanded={open}
               aria-label={t('setMilestone')}
               className="h-6 max-w-full px-1.5 gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
               <Diamond className="size-4 shrink-0 text-amber-500" />
               <span className="truncate">
                  {projectDetailQuery.isLoading
                     ? t('loadingMilestones')
                     : projectDetailQuery.isError && !selectedMilestone
                       ? value || t('milestonesUnavailable')
                       : (selectedMilestone?.name ?? value ?? tCommon('noMilestone'))}
               </span>
               <ChevronDown className="size-3 shrink-0 opacity-50" />
            </Button>
         </PopoverTrigger>
         <PopoverContent
            className="border-input w-full min-w-[var(--radix-popper-anchor-width)] p-0"
            align="start"
            onPointerDownCapture={() => onInteractionStart?.()}
         >
            {projectDetailQuery.isError ? (
               <div className="p-2">
                  <QueryErrorState
                     subject={tCatalog('subject.projectMilestones')}
                     error={projectDetailQuery.error}
                     compact
                     onRetry={() => void projectDetailQuery.refetch()}
                  />
                  <Button
                     type="button"
                     size="sm"
                     variant="ghost"
                     className="mt-2 w-full justify-start"
                     onClick={() => choose(undefined)}
                  >
                     {tCommon('noMilestone')}
                  </Button>
               </div>
            ) : projectDetailQuery.isLoading ? (
               <div className="px-3 py-6 text-center text-sm text-muted-foreground" role="status">
                  {t('loadingProjectMilestones')}
               </div>
            ) : (
               <Command>
                  <CommandInput placeholder={t('searchMilestones')} />
                  <CommandList>
                     {milestones.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-muted-foreground">
                           {t('noMilestonesInThisProject')}
                        </div>
                     ) : (
                        <CommandEmpty>{t('noMilestoneFound')}</CommandEmpty>
                     )}
                     <CommandGroup>
                        <CommandItem
                           value="__no_milestone__"
                           onSelect={() => choose(undefined)}
                           className="flex items-center justify-between"
                        >
                           <span className="text-muted-foreground">{tCommon('noMilestone')}</span>
                           {!value && <CheckIcon size={16} className="ml-auto" />}
                        </CommandItem>
                        {milestones.map((milestone) => (
                           <CommandItem
                              key={milestone.id}
                              value={milestone.name}
                              onSelect={() => choose(milestone.name)}
                              className="flex items-center justify-between"
                           >
                              <span className="flex min-w-0 items-center gap-2">
                                 <Diamond className="size-4 shrink-0 text-amber-500" />
                                 <span className="truncate">{milestone.name}</span>
                              </span>
                              {value === milestone.name && (
                                 <CheckIcon size={16} className="ml-auto" />
                              )}
                           </CommandItem>
                        ))}
                     </CommandGroup>
                  </CommandList>
               </Command>
            )}
         </PopoverContent>
      </Popover>
   );
}
