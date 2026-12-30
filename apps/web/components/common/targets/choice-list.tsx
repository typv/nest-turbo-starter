'use client';

import { type ReactNode, useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

export interface Choice {
   id: string;
   label: string;
   note?: string;
   /** Cannot be chosen, but an earlier choice can still be cleared. */
   isLocked?: boolean;
}

interface ChoiceListProps {
   legend: string;
   choices: Choice[];
   chosenIds: string[];
   onChange: (chosenIds: string[]) => void;
   disabled: boolean;
   /** Hints below the list. */
   children?: ReactNode;
}

export function ChoiceList({
   legend,
   choices,
   chosenIds,
   onChange,
   disabled,
   children,
}: ChoiceListProps) {
   const listId = useId();

   return (
      <fieldset className="min-w-0 space-y-2">
         <legend className="text-sm leading-none font-medium">{legend}</legend>
         {choices.length > 0 && (
            <ul className="relative max-h-44 space-y-2.5 overflow-y-auto rounded-md border p-3">
               {choices.map(({ id, label, note, isLocked }) => {
                  const isChosen = chosenIds.includes(id);
                  const inputId = `${listId}-${id}`;
                  return (
                     <li key={id} className="flex items-start gap-2">
                        <Checkbox
                           id={inputId}
                           checked={isChosen}
                           disabled={disabled || (isLocked && !isChosen)}
                           aria-describedby={note ? `${inputId}-note` : undefined}
                           onCheckedChange={(checked) =>
                              onChange(
                                 checked
                                    ? [...chosenIds, id]
                                    : chosenIds.filter((chosenId) => chosenId !== id)
                              )
                           }
                        />
                        <Label htmlFor={inputId} className="min-w-0 flex-1 leading-4 font-normal">
                           <span className="min-w-0 break-words">{label}</span>
                        </Label>
                        {note && (
                           <span
                              id={`${inputId}-note`}
                              className="shrink-0 text-xs text-muted-foreground"
                           >
                              {note}
                           </span>
                        )}
                     </li>
                  );
               })}
            </ul>
         )}
         {children}
      </fieldset>
   );
}
