'use client';

import { ArrowLeftRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { COST_KINDS, type CostGroupBy } from '@/lib/cost-report';
import { CostPeriodPicker } from './cost-period-picker';
import type { CostView } from './use-cost-view';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

const GROUP_LABELS: Record<CostGroupBy, MessageKey<'workspace'>> = {
   project: 'byProject',
   item: 'byCost',
   kind: 'byType',
};

function ToolbarSelect({
   label,
   value,
   options,
   onChange,
}: {
   label: string;
   value: string;
   options: { value: string; label: string }[];
   onChange: (value: string) => void;
}) {
   return (
      <Select value={value} onValueChange={onChange}>
         <SelectTrigger aria-label={label} className="h-8 w-auto max-w-52 gap-2 text-xs">
            <SelectValue />
         </SelectTrigger>
         <SelectContent>
            {options.map((option) => (
               <SelectItem key={option.value} value={option.value}>
                  {option.label}
               </SelectItem>
            ))}
         </SelectContent>
      </Select>
   );
}

interface CostToolbarProps {
   view: CostView;
   /** Left out inside a project. */
   projects?: { value: string; label: string }[];
   /** Left out for members, who cannot change the rates. */
   onEditRates?: () => void;
   onAdd: () => void;
}

const ALL = 'all';

export function CostToolbar({ view, projects, onEditRates, onAdd }: CostToolbarProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');

   const groupings = (Object.keys(GROUP_LABELS) as CostGroupBy[]).filter(
      (grouping) => projects || grouping !== 'project'
   );

   return (
      <div className="flex flex-wrap items-center gap-2">
         <CostPeriodPicker view={view} />
         <ToolbarSelect
            label={t('groupBy')}
            value={view.groupBy}
            options={groupings.map((value) => ({ value, label: t(GROUP_LABELS[value]) }))}
            onChange={view.setGroupBy}
         />
         {projects && (
            <ToolbarSelect
               label={t('filterByProject')}
               value={view.projectId ?? ALL}
               options={[{ value: ALL, label: t('allProjects') }, ...projects]}
               onChange={(value) => view.setProjectId(value === ALL ? null : value)}
            />
         )}
         <ToolbarSelect
            label={t('filterByType')}
            value={view.kind ?? ALL}
            options={[
               { value: ALL, label: t('allTypes') },
               ...COST_KINDS.map((kind) => ({ value: kind, label: tCatalog(`costKind.${kind}`) })),
            ]}
            onChange={(value) => view.setKind(value === ALL ? null : value)}
         />
         <div className="ml-auto flex flex-wrap items-center gap-2">
            {onEditRates && (
               <Button size="sm" variant="outline" className="h-8" onClick={onEditRates}>
                  <ArrowLeftRight className="size-4" />
                  {t('exchangeRates')}
               </Button>
            )}
            <Button size="sm" className="h-8" onClick={onAdd}>
               <Plus className="size-4" />
               {t('addCost')}
            </Button>
         </div>
      </div>
   );
}
