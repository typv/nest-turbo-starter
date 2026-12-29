'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { type CostChartRow, type CostSeries, daysInMonth } from '@/lib/cost-report';
import type { CostMonth } from '@/services/costs.service';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';

const SEGMENT_GAP = 2;
const RADIUS = 4;

interface SegmentProps {
   x?: number;
   y?: number;
   width?: number;
   height?: number;
   payload?: CostChartRow;
}

/** One part of a column: a gap above the next part, rounded only at the very top. */
function Segment({
   x = 0,
   y = 0,
   width = 0,
   height = 0,
   payload,
   series,
   index,
}: SegmentProps & { series: CostSeries[]; index: number }) {
   if (height <= 0 || !payload) return null;
   const isTop = series.slice(index + 1).every(({ id }) => !payload.values[id]);
   const top = isTop || height <= SEGMENT_GAP ? y : y + SEGMENT_GAP;
   const bottom = y + height;
   const radius = isTop ? Math.min(RADIUS, bottom - top, width / 2) : 0;
   return (
      <path
         fill={series[index].color}
         d={`M${x},${bottom}V${top + radius}Q${x},${top} ${x + radius},${top}H${x + width - radius}Q${x + width},${top} ${x + width},${top + radius}V${bottom}Z`}
      />
   );
}

function ChartTooltip({
   active,
   payload,
   series,
}: {
   active?: boolean;
   payload?: { payload: CostChartRow }[];
   series: CostSeries[];
}) {
   const { formatMonth, formatVnd } = useCostFormatters();
   const t = useTranslations('workspace');
   const noteOf = (entry: CostMonth | undefined) => {
      if (entry?.usedDays) {
         return t('costUsedDays', { used: entry.usedDays, total: daysInMonth(entry.month) });
      }
      return entry?.paidDay ? t('costPaidOnDay', { day: entry.paidDay }) : null;
   };
   const row = payload?.[0]?.payload;
   if (!active || !row) return null;
   return (
      <div className="max-w-72 rounded-md border bg-popover p-3 text-xs text-popover-foreground shadow-md">
         <div className="mb-2 flex justify-between gap-6">
            <span className="text-muted-foreground">{formatMonth(row.month)}</span>
            <span className="font-semibold tabular-nums">{formatVnd(row.total)}</span>
         </div>
         <ul className="space-y-1">
            {series
               .filter(({ id }) => row.values[id] > 0)
               .toReversed()
               .map(({ id, label, color }) => {
                  const note = noteOf(row.costMonths[id]);
                  return (
                     <li key={id}>
                        <div className="flex items-center gap-2">
                           <span className="h-0.5 w-3 shrink-0" style={{ background: color }} />
                           <span className="min-w-0 flex-1 truncate text-muted-foreground">
                              {label}
                           </span>
                           <span className="tabular-nums">{formatVnd(row.values[id])}</span>
                        </div>
                        {note && <div className="pl-5 text-muted-foreground">{note}</div>}
                     </li>
                  );
               })}
         </ul>
      </div>
   );
}

/** Stacked columns per month. The table below the chart carries the same numbers. */
export function CostChart({ rows, series }: { rows: CostChartRow[]; series: CostSeries[] }) {
   const { formatMonth, formatCompactVnd } = useCostFormatters();
   const t = useTranslations('workspace');

   return (
      <figure className="rounded-lg border p-4">
         <figcaption className="text-sm font-medium">{t('monthlyCostsVnd')}</figcaption>
         <div className="mt-4 text-foreground">
            <ResponsiveContainer width="100%" height={280}>
               <BarChart
                  data={rows}
                  margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                  accessibilityLayer
               >
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                     dataKey="month"
                     tickFormatter={formatMonth}
                     tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                     axisLine={{ stroke: 'var(--border)' }}
                     tickLine={false}
                     minTickGap={8}
                  />
                  <YAxis
                     width={56}
                     tickFormatter={formatCompactVnd}
                     tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                     axisLine={false}
                     tickLine={false}
                  />
                  <Tooltip
                     cursor={{ fill: 'var(--accent)', opacity: 0.6 }}
                     content={<ChartTooltip series={series} />}
                  />
                  {series.map(({ id, label }, index) => (
                     <Bar
                        key={id}
                        dataKey={(row: CostChartRow) => row.values[id]}
                        name={label}
                        stackId="cost"
                        maxBarSize={24}
                        isAnimationActive={false}
                        shape={(props: SegmentProps) => (
                           <Segment {...props} series={series} index={index} />
                        )}
                     />
                  ))}
               </BarChart>
            </ResponsiveContainer>
         </div>
         <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {series.map(({ id, label, color }) => (
               <li key={id} className="flex min-w-0 items-center gap-1.5">
                  <span
                     className="size-2.5 shrink-0 rounded-[2px]"
                     style={{ background: color }}
                     aria-hidden
                  />
                  <span className="truncate">{label}</span>
               </li>
            ))}
         </ul>
      </figure>
   );
}
