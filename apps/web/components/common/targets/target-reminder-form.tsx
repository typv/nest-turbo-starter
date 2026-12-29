'use client';

import { type FormEvent, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useSaveTargetReminders } from '@/hooks/queries/use-targets-query';
import { MAX_REMINDER_TIMES, reminderTimeProblem } from '@/lib/target-reminders';
import type { TargetReminders } from '@/services/targets.service';
import { TimeZoneSelect } from './time-zone-select';

interface TargetReminderFormProps {
   workspaceId: string;
   saved: TargetReminders;
   /** Reminders can be saved before a group is linked, but nobody receives them. */
   hasNoGroup: boolean;
}

export function TargetReminderForm({ workspaceId, saved, hasNoGroup }: TargetReminderFormProps) {
   const t = useTranslations('targets');
   const tCommon = useTranslations('common');
   const save = useSaveTargetReminders(workspaceId);
   const [draft, setDraft] = useState(saved);
   const [newTime, setNewTime] = useState('');
   const change = (changes: Partial<TargetReminders>) => setDraft({ ...draft, ...changes });

   const problem = newTime ? reminderTimeProblem(draft.times, newTime) : null;
   const needsTime = draft.enabled && draft.times.length === 0;

   const addTime = () => {
      if (!newTime || problem) return;
      change({ times: [...draft.times, newTime].sort() });
      setNewTime('');
   };

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (needsTime || save.isPending) return;
      save.mutate(draft, { onSuccess: setDraft });
   };

   return (
      <form onSubmit={handleSubmit} className="space-y-4">
         <div className="flex items-center justify-between gap-2">
            <Label htmlFor="reminders-enabled">{t('sendReminders')}</Label>
            <Switch
               id="reminders-enabled"
               checked={draft.enabled}
               onCheckedChange={(enabled) => change({ enabled })}
            />
         </div>
         {draft.enabled && hasNoGroup && (
            <p className="text-xs text-muted-foreground">{t('noGroupYet')}</p>
         )}
         <div className="space-y-2">
            <Label htmlFor="reminders-time-zone">{t('timeZone')}</Label>
            <TimeZoneSelect
               id="reminders-time-zone"
               value={draft.timezone}
               onChange={(timezone) => change({ timezone })}
            />
         </div>
         <div className="space-y-2">
            <Label htmlFor="reminders-new-time">{t('reminderTimes')}</Label>
            {draft.times.length > 0 && (
               <ul className="flex flex-wrap gap-2">
                  {draft.times.map((time) => (
                     <li
                        key={time}
                        className="flex items-center gap-1 rounded-md border py-0.5 pr-0.5 pl-2 text-sm tabular-nums"
                     >
                        {time}
                        <Button
                           type="button"
                           variant="ghost"
                           size="icon"
                           className="size-6"
                           aria-label={t('removeTime', { time })}
                           onClick={() =>
                              change({ times: draft.times.filter((item) => item !== time) })
                           }
                        >
                           <X className="size-3.5" />
                        </Button>
                     </li>
                  ))}
               </ul>
            )}
            <div className="flex gap-2">
               <Input
                  id="reminders-new-time"
                  type="time"
                  aria-label={t('newTime')}
                  aria-invalid={problem !== null}
                  aria-describedby="reminders-time-hint"
                  className="w-36"
                  value={newTime}
                  onChange={(event) => setNewTime(event.target.value)}
                  onKeyDown={(event) => {
                     // Enter adds the time instead of saving the form without it.
                     if (event.key !== 'Enter' || !newTime) return;
                     event.preventDefault();
                     addTime();
                  }}
               />
               <Button
                  type="button"
                  variant="outline"
                  disabled={!newTime || problem !== null}
                  onClick={addTime}
               >
                  {t('addTime')}
               </Button>
            </div>
            <p
               id="reminders-time-hint"
               aria-live="polite"
               className="text-xs text-destructive empty:hidden"
            >
               {problem === 'duplicate' && t('timeExists', { time: newTime })}
               {problem === 'tooMany' && t('tooManyTimes', { max: MAX_REMINDER_TIMES })}
               {!problem && needsTime && t('needsATime')}
            </p>
         </div>
         <Button type="submit" size="sm" disabled={needsTime || save.isPending}>
            {save.isPending && <Loader2 className="size-3.5 animate-spin" />}
            {tCommon('save')}
         </Button>
      </form>
   );
}
