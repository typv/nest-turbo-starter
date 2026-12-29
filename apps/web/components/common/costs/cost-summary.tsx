'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { formatMonth, formatVnd, summarize } from '@/lib/cost-report';
import type { CostItem } from '@/services/costs.service';

const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });

function Stat({
   label,
   value,
   children,
}: {
   label: string;
   value: string;
   children?: React.ReactNode;
}) {
   return (
      <div className="min-w-0 rounded-lg border p-4">
         <dt className="text-xs text-muted-foreground">{label}</dt>
         <dd className="mt-1 text-xl font-semibold break-words">{value}</dd>
         {children && <dd className="mt-1 text-xs text-muted-foreground">{children}</dd>}
      </div>
   );
}

export function CostSummary({ months, items }: { months: string[]; items: CostItem[] }) {
   const { current, previous, change, changeRatio, average } = summarize(months, items);
   const sign = change > 0 ? '+' : change < 0 ? '−' : '';
   const Arrow = change > 0 ? ArrowUp : ArrowDown;

   return (
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
         <Stat label={`This month (${formatMonth(months.at(-1)!)})`} value={formatVnd(current)} />
         <Stat label="Compared with last month" value={`${sign}${formatVnd(Math.abs(change))}`}>
            <span className="inline-flex items-center gap-1">
               {change !== 0 && <Arrow className="size-3" aria-hidden />}
               {changeRatio === null ? '—' : `${sign}${percent.format(Math.abs(changeRatio))}`}
               <span>· last month {formatVnd(previous)}</span>
            </span>
         </Stat>
         <Stat label="Monthly average" value={formatVnd(average)}>
            Counted from the first month with a cost in this period
         </Stat>
      </dl>
   );
}
