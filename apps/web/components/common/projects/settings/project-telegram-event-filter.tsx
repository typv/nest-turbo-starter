'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { INTEGRATION_EVENT_GROUPS } from '@/lib/integration-event-labels';
import { useTranslations } from 'use-intl';

interface ProjectTelegramEventFilterProps {
   idPrefix: string;
   value: string[];
   /** Event types the server accepts; unknown labels are hidden. */
   available: string[];
   disabled?: boolean;
   onChange: (next: string[]) => void;
}

/** Checkbox list of event types a Telegram group receives, grouped Project / Issues. */
export function ProjectTelegramEventFilter({
   idPrefix,
   value,
   available,
   disabled,
   onChange,
}: ProjectTelegramEventFilterProps) {
   const t = useTranslations('catalog');
   const selected = new Set(value);
   const toggle = (type: string, checked: boolean) => {
      const next = new Set(selected);
      if (checked) next.add(type);
      else next.delete(type);
      onChange(available.filter((eventType) => next.has(eventType)));
   };

   return (
      <div className="grid gap-4 sm:grid-cols-2">
         {INTEGRATION_EVENT_GROUPS.map((group) => (
            <fieldset key={group.id} className="flex flex-col gap-2">
               <legend className="text-xs font-medium text-muted-foreground mb-1">
                  {t(`integrationEventGroup.${group.id}`)}
               </legend>
               {group.events
                  .filter((type) => available.includes(type))
                  .map((type) => {
                     const id = `${idPrefix}-${type}`;
                     return (
                        <div key={type} className="flex items-center gap-2">
                           <Checkbox
                              id={id}
                              checked={selected.has(type)}
                              disabled={disabled}
                              onCheckedChange={(checked) => toggle(type, checked === true)}
                           />
                           <Label htmlFor={id} className="text-sm font-normal">
                              {t(`integrationEvent.${type}`)}
                           </Label>
                        </div>
                     );
                  })}
            </fieldset>
         ))}
      </div>
   );
}
