'use client';

import { type FormEvent, useState } from 'react';
import { CalendarRange, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MAX_PERIOD_MONTHS, periodProblem } from '@/lib/cost-report';
import { MonthSelect } from './month-select';
import type { CostView } from './use-cost-view';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';

const PRESETS = [
   { value: '6', months: 6 },
   { value: '12', months: 12 },
];

/** Mounted only while open, so its fields always start from the period on screen. */
function PeriodForm({ view, onClose }: { view: CostView; onClose: () => void }) {
   const t = useTranslations('workspace');
   const tCatalog = useTranslations('catalog');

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
         <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('recentMonths')}>
            {PRESETS.map(({ value, months }) => (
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
                  {t('lastLabel', { label: t('monthsCount', { count: months }) })}
               </Button>
            ))}
         </div>
         <div className="space-y-2">
            <Label htmlFor="period-from">{t('startMonth')}</Label>
            <MonthSelect id="period-from" label={t('startMonth')} value={from} onChange={setFrom} />
         </div>
         <div className="space-y-2">
            <Label htmlFor="period-to">{t('endMonth')}</Label>
            <MonthSelect id="period-to" label={t('endMonth')} value={to} onChange={setTo} />
         </div>
         <p aria-live="polite" className="text-xs text-destructive empty:hidden">
            {problem && tCatalog(`cost.${problem}`, { count: MAX_PERIOD_MONTHS })}
         </p>
         <Button type="submit" size="sm" className="w-full" disabled={Boolean(problem)}>
            {t('apply')}
         </Button>
      </form>
   );
}

export function CostPeriodPicker({ view }: { view: CostView }) {
   const { formatMonth } = useCostFormatters();
   const t = useTranslations('workspace');

   const [isOpen, setIsOpen] = useState(false);
   const preset = PRESETS.find(({ value }) => value === view.preset);
   const period = preset
      ? t('monthsCount', { count: preset.months })
      : view.from === view.to
        ? formatMonth(view.from)
        : `${formatMonth(view.from)} – ${formatMonth(view.to)}`;

   return (
      <Popover open={isOpen} onOpenChange={setIsOpen}>
         <PopoverTrigger asChild>
            <Button
               variant="outline"
               size="sm"
               className="h-8 gap-2 text-xs font-normal"
               aria-label={t('periodPeriod', { period })}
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
