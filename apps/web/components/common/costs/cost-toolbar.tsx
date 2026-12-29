'use client';

import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { COST_KIND_LABELS, type CostGroupBy } from '@/lib/cost-report';
import type { CostView } from './use-cost-view';

const GROUP_LABELS: Record<CostGroupBy, string> = {
   project: 'Theo project',
   item: 'Theo khoản chi',
   kind: 'Theo loại',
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
   onAdd: () => void;
}

const ALL = 'all';

export function CostToolbar({ view, projects, onAdd }: CostToolbarProps) {
   const groupings = (Object.keys(GROUP_LABELS) as CostGroupBy[]).filter(
      (grouping) => projects || grouping !== 'project'
   );

   return (
      <div className="flex flex-wrap items-center gap-2">
         <ToolbarSelect
            label="Khoảng thời gian"
            value={view.range}
            options={[
               { value: '6', label: '6 tháng' },
               { value: '12', label: '12 tháng' },
            ]}
            onChange={view.setRange}
         />
         <ToolbarSelect
            label="Nhóm"
            value={view.groupBy}
            options={groupings.map((value) => ({ value, label: GROUP_LABELS[value] }))}
            onChange={view.setGroupBy}
         />
         {projects && (
            <ToolbarSelect
               label="Lọc theo project"
               value={view.projectId ?? ALL}
               options={[{ value: ALL, label: 'Mọi project' }, ...projects]}
               onChange={(value) => view.setProjectId(value === ALL ? null : value)}
            />
         )}
         <ToolbarSelect
            label="Lọc theo loại"
            value={view.kind ?? ALL}
            options={[
               { value: ALL, label: 'Mọi loại' },
               ...Object.entries(COST_KIND_LABELS).map(([value, label]) => ({ value, label })),
            ]}
            onChange={(value) => view.setKind(value === ALL ? null : value)}
         />
         <Button size="sm" className="ml-auto h-8" onClick={onAdd}>
            <Plus className="size-4" />
            Thêm chi phí
         </Button>
      </div>
   );
}
