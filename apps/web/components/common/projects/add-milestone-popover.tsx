'use client';

import { DateField } from '@/components/common/date-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { useAddMilestone } from '@/hooks/queries/use-projects-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';

interface AddMilestonePopoverProps {
   projectId: string;
}

/** Small popover to add a milestone (name + optional target date) to a project. */
export function AddMilestonePopover({ projectId }: AddMilestonePopoverProps) {
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const [open, setOpen] = useState(false);
   const [name, setName] = useState('');
   const [description, setDescription] = useState('');
   const [targetDate, setTargetDate] = useState('');
   const { mutate: addMilestone, isPending } = useAddMilestone();

   const handleSubmit = () => {
      const trimmed = name.trim();
      if (!trimmed) return;
      addMilestone(
         {
            projectId,
            payload: {
               name: trimmed,
               description: description.trim() || undefined,
               targetDate: targetDate || undefined,
            },
         },
         {
            onSuccess: () => {
               setName('');
               setDescription('');
               setTargetDate('');
               setOpen(false);
            },
         }
      );
   };

   return (
      <Popover open={open} onOpenChange={setOpen}>
         <PopoverTrigger asChild>
            <button className="text-muted-foreground hover:text-foreground transition-colors">
               <Plus className="size-3.5" />
            </button>
         </PopoverTrigger>
         <PopoverContent className="w-64 p-3 flex flex-col gap-2" align="end">
            <Input
               placeholder={t('milestoneName')}
               value={name}
               onChange={(e) => setName(e.target.value)}
               onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
               autoFocus
            />
            <Textarea
               aria-label={t('milestoneDescription')}
               placeholder={tCommon('description')}
               value={description}
               onChange={(e) => setDescription(e.target.value)}
            />
            <DateField
               label={t('milestoneTargetDate')}
               value={targetDate}
               onChange={setTargetDate}
            />
            <Button size="sm" onClick={handleSubmit} disabled={!name.trim() || isPending}>
               {t('addMilestone')}
            </Button>
         </PopoverContent>
      </Popover>
   );
}
