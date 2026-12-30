'use client';

import { useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { useCostFormatters } from '@/i18n/use-formatters';
import type { CostGroup, CostGroupBy } from '@/lib/cost-report';
import { MONTH_AXIS, TOOLTIP_CURSOR, TooltipCard } from './cost-chart-parts';
import { ProjectCostsLink } from './project-costs-link';

const INITIAL_CHARTS = 6;

interface GroupRow {
   month: string;
   value: number;
}

function GroupTooltip({
   active,
   payload,
}: {
   active?: boolean;
   payload?: { payload: GroupRow }[];
}) {
   const { formatMonth, formatVnd } = useCostFormatters();
   const row = payload?.[0]?.payload;
   if (!active || !row) return null;
   return <TooltipCard title={formatMonth(row.month)} value={formatVnd(row.value)} />;
}

/** One small chart per project or cost, on one scale so that they compare. */
export function CostGroupCharts({
   months,
   groups,
   groupBy,
   colors,
}: {
   months: string[];
   groups: CostGroup[];
   groupBy: CostGroupBy;
   colors: Map<string, string>;
}) {
   const { formatMonth, formatVnd, formatPercent } = useCostFormatters();
   const t = useTranslations('workspace');
   const [showsAll, setShowsAll] = useState(false);

   const total = groups.reduce((sum, group) => sum + group.total, 0);
   const highest = Math.max(...groups.flatMap((group) => [...group.byMonth.values()]));
   const shown = showsAll ? groups : groups.slice(0, INITIAL_CHARTS);

   return (
      <section className="min-w-0 rounded-lg border p-4" aria-labelledby="cost-group-charts">
         <h2 id="cost-group-charts" className="text-sm font-medium">
            {t(groupBy === 'project' ? 'eachProjectByMonth' : 'eachCostByMonth')}
         </h2>
         <p className="mt-1 text-xs text-muted-foreground">{t('sameScaleShares')}</p>
         <ul className="mt-4 grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {shown.map((group) => (
               <li key={group.key} className="min-w-0">
                  <h3 className="truncate text-sm" title={group.label}>
                     <ProjectCostsLink projectId={group.projectId} name={group.label} />
                  </h3>
                  <p className="text-xs text-muted-foreground tabular-nums">
                     <span className="font-medium text-foreground">{formatVnd(group.total)}</span>
                     {' · '}
                     {formatPercent(group.total / total)}
                  </p>
                  <div className="mt-2">
                     <ResponsiveContainer width="100%" height={104}>
                        <BarChart
                           data={months.map((month) => ({
                              month,
                              value: group.byMonth.get(month) ?? 0,
                           }))}
                           margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
                           accessibilityLayer
                        >
                           <XAxis
                              {...MONTH_AXIS}
                              height={20}
                              padding={{ left: 12, right: 12 }}
                              tickFormatter={formatMonth}
                           />
                           <YAxis hide domain={[0, highest]} />
                           <Tooltip cursor={TOOLTIP_CURSOR} content={<GroupTooltip />} />
                           <Bar
                              dataKey="value"
                              fill={colors.get(group.key) ?? 'var(--series-other)'}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={24}
                              isAnimationActive={false}
                           />
                        </BarChart>
                     </ResponsiveContainer>
                  </div>
               </li>
            ))}
         </ul>
         {shown.length < groups.length && (
            <Button
               type="button"
               variant="ghost"
               size="sm"
               className="mt-3"
               onClick={() => setShowsAll(true)}
            >
               {t('showAllCount', { count: groups.length })}
            </Button>
         )}
      </section>
   );
}
