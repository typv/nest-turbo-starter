'use client';

import { type FormEvent, useState } from 'react';
import { CalendarRange, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatMonth, periodProblem } from '@/lib/cost-report';
import { MonthSelect } from './month-select';
import type { CostView } from './use-cost-view';

const PRESETS = [
   { value: '6', label: '6 months' },
   { value: '12', label: '12 months' },
];

/** Mounted only while open, so its fields always start from the period on screen. */
function PeriodForm({ view, onClose }: { view: CostView; onClose: () => void }) {
   const [from, setFrom] = useState(view.from);
   const [to, setTo] = useState(view.to);
   const problem = periodProblem(from, to);

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (problem) return;
      view.setPeriod(from, to);
      onClose();
   };

   return (
      <form onSubmit={handleSubmit} className="space-y-4">
         <div className="grid grid-cols-2 gap-2" role="group" aria-label="Recent months">
            {PRESETS.map(({ value, label }) => (
               <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={view.preset === value ? 'secondary' : 'outline'}
                  aria-pressed={view.preset === value}
                  onClick={() => {
                     view.setPreset(value);
                     onClose();
                  }}
               >
                  Last {label}
               </Button>
            ))}
         </div>
         <div className="space-y-2">
            <Label htmlFor="period-from">Start month</Label>
            <MonthSelect id="period-from" label="Start month" value={from} onChange={setFrom} />
         </div>
         <div className="space-y-2">
            <Label htmlFor="period-to">End month</Label>
            <MonthSelect id="period-to" label="End month" value={to} onChange={setTo} />
         </div>
         <p aria-live="polite" className="text-xs text-destructive empty:hidden">
            {problem}
         </p>
         <Button type="submit" size="sm" className="w-full" disabled={Boolean(problem)}>
            Apply
         </Button>
      </form>
   );
}

export function CostPeriodPicker({ view }: { view: CostView }) {
   const [isOpen, setIsOpen] = useState(false);
   const period =
      PRESETS.find(({ value }) => value === view.preset)?.label ??
      (view.from === view.to
         ? formatMonth(view.from)
         : `${formatMonth(view.from)} – ${formatMonth(view.to)}`);

   return (
      <Popover open={isOpen} onOpenChange={setIsOpen}>
         <PopoverTrigger asChild>
            <Button
               variant="outline"
               size="sm"
               className="h-8 gap-2 text-xs font-normal"
               aria-label={`Period: ${period}`}
            >
               <CalendarRange className="size-3.5 text-muted-foreground" aria-hidden />
               {period}
               <ChevronDown className="size-4 opacity-50" aria-hidden />
            </Button>
         </PopoverTrigger>
         <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)]">
            <PeriodForm view={view} onClose={() => setIsOpen(false)} />
         </PopoverContent>
      </Popover>
   );
}
