'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MAX_REMINDER_TIMES, reminderTimeProblem } from '@/lib/target-reminders';

interface ReminderTimesFieldProps {
   times: string[];
   onChange: (times: string[]) => void;
   disabled: boolean;
}

export function ReminderTimesField({ times, onChange, disabled }: ReminderTimesFieldProps) {
   const t = useTranslations('targets');
   const [newTime, setNewTime] = useState('');
   const problem = newTime ? reminderTimeProblem(times, newTime) : null;

   const addTime = () => {
      if (!newTime || problem) return;
      onChange([...times, newTime].sort());
      setNewTime('');
   };

   return (
      <div className="space-y-2">
         <Label htmlFor="reminder-new-time">{t('reminderTimes')}</Label>
         {times.length > 0 && (
            <ul className="flex flex-wrap gap-2">
               {times.map((time) => (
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
                        disabled={disabled}
                        onClick={() => onChange(times.filter((item) => item !== time))}
                     >
                        <X className="size-3.5" />
                     </Button>
                  </li>
               ))}
            </ul>
         )}
         <div className="flex gap-2">
            <Input
               id="reminder-new-time"
               type="time"
               aria-label={t('newTime')}
               aria-invalid={problem !== null}
               aria-describedby="reminder-time-hint"
               className="w-36"
               value={newTime}
               onChange={(event) => setNewTime(event.target.value)}
               onKeyDown={(event) => {
                  // Enter adds the time instead of saving the form without it.
                  if (event.key !== 'Enter' || !newTime) return;
                  event.preventDefault();
                  addTime();
               }}
               disabled={disabled}
            />
            <Button
               type="button"
               variant="outline"
               disabled={!newTime || problem !== null || disabled}
               onClick={addTime}
            >
               {t('addTime')}
            </Button>
         </div>
         <p
            id="reminder-time-hint"
            aria-live="polite"
            className="text-xs text-destructive-foreground empty:hidden"
         >
            {problem === 'duplicate' && t('timeExists', { time: newTime })}
            {problem === 'tooMany' && t('tooManyTimes', { max: MAX_REMINDER_TIMES })}
            {!problem && times.length === 0 && t('needsATime')}
         </p>
      </div>
   );
}
