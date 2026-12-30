'use client';

import { useRouter } from 'next/navigation';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';
import type { CostChartRow, CostGroupBy, CostSeries } from '@/lib/cost-report';
import { TooltipCard } from './cost-chart-parts';
import { ProjectCostsLink, useProjectCostsHref } from './project-costs-link';

interface Share {
   id: string;
   label: string;
   color: string;
   projectId?: string;
   value: number;
}

function ShareTooltip({
   active,
   payload,
   total,
}: {
   active?: boolean;
   payload?: { payload: Share }[];
   total: number;
}) {
   const { formatVnd, formatPercent } = useCostFormatters();
   const share = payload?.[0]?.payload;
   if (!active || !share) return null;
   return (
      <TooltipCard title={share.label} value={formatPercent(share.value / total)}>
         <span className="tabular-nums">{formatVnd(share.value)}</span>
      </TooltipCard>
   );
}

/** How the total of the period divides. The list beside the ring carries the numbers. */
export function CostShareChart({
   rows,
   series,
   groupBy,
}: {
   rows: CostChartRow[];
   series: CostSeries[];
   groupBy: CostGroupBy;
}) {
   const { formatVnd, formatPercent } = useCostFormatters();
   const t = useTranslations('workspace');
   const router = useRouter();
   const hrefOf = useProjectCostsHref();

   const shares: Share[] = series.map(({ id, label, color, projectId }) => ({
      id,
      label,
      color,
      projectId,
      value: rows.reduce((sum, row) => sum + row.values[id], 0),
   }));
   const total = shares.reduce((sum, share) => sum + share.value, 0);

   return (
      <figure className="min-w-0 rounded-lg border p-4">
         <figcaption className="text-sm font-medium">
            {t(groupBy === 'project' ? 'shareByProject' : 'shareByCost')}
         </figcaption>
         <div className="mt-4 flex flex-col items-center gap-5">
            <div className="relative w-full max-w-52">
               <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xs text-muted-foreground">{t('total')}</span>
                  <span className="text-sm font-semibold tabular-nums">{formatVnd(total)}</span>
               </div>
               <ResponsiveContainer width="100%" height={208}>
                  <PieChart>
                     <Tooltip
                        content={<ShareTooltip total={total} />}
                        wrapperStyle={{ zIndex: 1 }}
                     />
                     <Pie
                        data={shares}
                        dataKey="value"
                        nameKey="label"
                        innerRadius="68%"
                        outerRadius="100%"
                        startAngle={90}
                        endAngle={-270}
                        stroke="var(--container)"
                        strokeWidth={2}
                        rootTabIndex={-1}
                        isAnimationActive={false}
                     >
                        {shares.map(({ id, color, projectId }) => (
                           <Cell
                              key={id}
                              fill={color}
                              {...(projectId && {
                                 cursor: 'pointer',
                                 onClick: () => router.push(hrefOf(projectId)),
                              })}
                           />
                        ))}
                     </Pie>
                  </PieChart>
               </ResponsiveContainer>
            </div>
            <ul className="w-full space-y-2 text-xs">
               {shares.map(({ id, label, color, projectId, value }) => (
                  <li key={id} className="flex items-center gap-2">
                     <span
                        className="size-2.5 shrink-0 rounded-[2px]"
                        style={{ background: color }}
                        aria-hidden
                     />
                     <span className="min-w-0 flex-1 truncate" title={label}>
                        <ProjectCostsLink projectId={projectId} name={label} />
                     </span>
                     <span className="text-muted-foreground tabular-nums">{formatVnd(value)}</span>
                     <span className="w-12 text-right font-medium tabular-nums">
                        {formatPercent(value / total)}
                     </span>
                  </li>
               ))}
            </ul>
         </div>
      </figure>
   );
}
