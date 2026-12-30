'use client';

import {
   Bar,
   BarChart,
   CartesianGrid,
   LabelList,
   ReferenceLine,
   ResponsiveContainer,
   Tooltip,
   XAxis,
   YAxis,
} from 'recharts';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';
import type { CostChangeRow } from '@/lib/cost-report';
import { MONTH_AXIS, TOOLTIP_CURSOR, TooltipCard, VALUE_AXIS } from './cost-chart-parts';

const MAX_TOOLTIP_GROUPS = 5;
/** With more columns the labels would run into each other. */
const MAX_LABELLED_MONTHS = 6;

function ChangeTooltip({
   active,
   payload,
   colors,
}: {
   active?: boolean;
   payload?: { payload: CostChangeRow }[];
   colors: Map<string, string>;
}) {
   const { formatMonth, formatChange } = useCostFormatters();
   const t = useTranslations('workspace');
   const tCatalog = useTranslations('catalog');
   const row = payload?.[0]?.payload;
   if (!active || !row) return null;

   const rest = row.groups.slice(MAX_TOOLTIP_GROUPS);
   const lines = row.groups.slice(0, MAX_TOOLTIP_GROUPS);
   if (rest.length > 0) {
      lines.push({
         key: 'other',
         label: tCatalog('cost.other', { count: rest.length }),
         change: rest.reduce((sum, group) => sum + group.change, 0),
      });
   }
   return (
      <TooltipCard title={formatMonth(row.month)} value={formatChange(row.change)}>
         {lines.length === 0 ? (
            <p className="text-muted-foreground">{t('noChangeFromMonthBefore')}</p>
         ) : (
            <ul className="space-y-1">
               {lines.map(({ key, label, change }) => (
                  <li key={key} className="flex items-center gap-2">
                     <span
                        className="h-0.5 w-3 shrink-0"
                        style={{ background: colors.get(key) ?? 'var(--series-other)' }}
                     />
                     <span className="min-w-0 flex-1 truncate text-muted-foreground">{label}</span>
                     <span className="tabular-nums">{formatChange(change)}</span>
                  </li>
               ))}
            </ul>
         )}
      </TooltipCard>
   );
}

/**
 * How much more or less each month cost than the one before. The side of the
 * zero line shows the direction, so the colours of the projects stay theirs.
 */
export function CostChangeChart({
   rows,
   colors,
   openMonth,
}: {
   rows: CostChangeRow[];
   colors: Map<string, string>;
   /** The month in progress, when the chart shows it. */
   openMonth?: string;
}) {
   const { formatMonth, formatCompactVnd } = useCostFormatters();
   const t = useTranslations('workspace');
   const formatLabel = (change: number) =>
      change === 0 ? '' : `${change > 0 ? '+' : '−'}${formatCompactVnd(Math.abs(change))}`;

   return (
      <figure className="flex min-w-0 flex-col rounded-lg border p-4">
         <figcaption className="text-sm font-medium">{t('monthlyChangeVnd')}</figcaption>
         {rows.length === 0 ? (
            <p className="m-auto py-10 text-sm text-muted-foreground">
               {t('chooseAtLeast2Months')}
            </p>
         ) : (
            <div className="mt-4 text-foreground">
               <ResponsiveContainer width="100%" height={280}>
                  <BarChart
                     data={rows}
                     margin={{ top: 20, right: 8, bottom: 12, left: 0 }}
                     accessibilityLayer
                  >
                     <CartesianGrid vertical={false} stroke="var(--border)" />
                     <XAxis {...MONTH_AXIS} axisLine={false} tickFormatter={formatMonth} />
                     <YAxis {...VALUE_AXIS} tickFormatter={formatCompactVnd} />
                     <ReferenceLine y={0} stroke="var(--muted-foreground)" />
                     <Tooltip cursor={TOOLTIP_CURSOR} content={<ChangeTooltip colors={colors} />} />
                     <Bar
                        dataKey="change"
                        fill="var(--muted-foreground)"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={24}
                        isAnimationActive={false}
                     >
                        {rows.length <= MAX_LABELLED_MONTHS && (
                           <LabelList
                              dataKey="change"
                              position="top"
                              formatter={formatLabel}
                              fontSize={11}
                              fill="var(--foreground)"
                           />
                        )}
                     </Bar>
                  </BarChart>
               </ResponsiveContainer>
            </div>
         )}
         {openMonth && rows.length > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
               {t('monthMayMissBills', { month: formatMonth(openMonth) })}
            </p>
         )}
      </figure>
   );
}
