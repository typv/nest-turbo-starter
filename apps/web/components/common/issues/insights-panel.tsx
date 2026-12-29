'use client';

import { Button } from '@/components/ui/button';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { Issue } from '@/mock-data/issues';
import { priorities } from '@/lib/priority-catalog';
import { Status, workflowOrderedStatus } from '@/lib/workflow-status';
import { useRightPanelStore } from '@/store/right-panel-store';
import { X } from 'lucide-react';
import { useMemo } from 'react';
import { usePanelFilter } from './use-panel-filter';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTranslations } from 'use-intl';
import { useCatalogLabels } from '@/i18n/use-catalog-labels';

const PRIORITY_COLORS: Record<string, string> = {
   'no-priority': '#64748b',
   'urgent': '#eb5757',
   'high': '#f2994a',
   'medium': '#facc15',
   'low': '#4cb782',
};

interface InsightsRow {
   status: Status;
   total: number;
   byPriority: Record<string, number>;
}

interface InsightsPanelProps {
   issues: Issue[];
   statuses?: Status[];
}

/** Custom X axis tick rendering the status icon under each bar. */
function StatusTick(props: {
   x?: number;
   y?: number;
   payload?: { value: string };
   statuses: Status[];
}) {
   const { x = 0, y = 0, payload } = props;
   const currentStatus = props.statuses.find((s) => s.id === payload?.value);
   if (!currentStatus) return <g />;

   const Icon = currentStatus.icon;
   return (
      <g transform={`translate(${x - 7}, ${y + 2})`}>
         <Icon />
      </g>
   );
}

/**
 * Analytics side panel ("insights"): issue count sliced by status and
 * segmented by priority — stacked bar chart + detail table.
 */
export function InsightsPanel({ issues, statuses = workflowOrderedStatus }: InsightsPanelProps) {
   const { priorityLabel } = useCatalogLabels();
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const { closePanel } = useRightPanelStore();
   const { isActive, toggle } = usePanelFilter();

   const rows = useMemo<InsightsRow[]>(() => {
      return statuses
         .map((s) => {
            const statusIssues = issues.filter((issue) => issue.status.id === s.id);
            const byPriority: Record<string, number> = {};
            for (const priority of priorities) {
               byPriority[priority.id] = statusIssues.filter(
                  (issue) => issue.priority.id === priority.id
               ).length;
            }
            return { status: s, total: statusIssues.length, byPriority };
         })
         .filter((row) => row.total > 0);
   }, [issues, statuses]);

   const chartData = useMemo(
      () =>
         rows.map((row) => ({
            id: row.status.id,
            name: row.status.name,
            ...row.byPriority,
         })),
      [rows]
   );

   return (
      <div className="flex flex-col h-full w-full">
         {/* Header */}
         <div className="flex items-center justify-between px-4 pt-4 pb-2 shrink-0">
            <div className="flex items-baseline gap-1.5">
               <span className="text-xl font-semibold">{issues.length}</span>
               <span className="text-sm text-muted-foreground">{tCommon('issues')}</span>
            </div>
            <Button variant="ghost" size="icon" className="size-7" onClick={closePanel}>
               <X className="size-4" />
            </Button>
         </div>

         {/* Measure / Slice / Segment */}
         <div className="grid grid-cols-3 gap-2 px-4 pb-4 shrink-0">
            <div className="flex flex-col gap-1">
               <span className="text-xs text-muted-foreground">{t('measure')}</span>
               <Select defaultValue="issue-count">
                  <SelectTrigger className="h-8 text-xs w-full">
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="issue-count">{t('issueCount')}</SelectItem>
                  </SelectContent>
               </Select>
            </div>
            <div className="flex flex-col gap-1">
               <span className="text-xs text-muted-foreground">{t('slice')}</span>
               <Select defaultValue="status">
                  <SelectTrigger className="h-8 text-xs w-full">
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="status">{tCommon('status')}</SelectItem>
                  </SelectContent>
               </Select>
            </div>
            <div className="flex flex-col gap-1">
               <span className="text-xs text-muted-foreground">{t('segment')}</span>
               <Select defaultValue="priority">
                  <SelectTrigger className="h-8 text-xs w-full">
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="priority">{tCommon('priority')}</SelectItem>
                  </SelectContent>
               </Select>
            </div>
         </div>

         {/* Stacked bar chart */}
         <div className="px-2 shrink-0">
            <ResponsiveContainer width="100%" height={220}>
               <BarChart data={chartData} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
                  <XAxis
                     dataKey="id"
                     tick={<StatusTick statuses={statuses} />}
                     axisLine={false}
                     tickLine={false}
                     interval={0}
                  />
                  <YAxis
                     width={34}
                     tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.6 }}
                     axisLine={false}
                     tickLine={false}
                     allowDecimals={false}
                  />
                  <Tooltip
                     cursor={{ fill: 'var(--accent)', opacity: 0.4 }}
                     contentStyle={{
                        background: 'var(--popover)',
                        border: '1px solid var(--border)',
                        borderRadius: 6,
                        fontSize: 12,
                        color: 'var(--popover-foreground)',
                     }}
                  />
                  {priorities.map((priority) => (
                     <Bar
                        key={priority.id}
                        dataKey={priority.id}
                        name={priorityLabel(priority)}
                        stackId="issues"
                        fill={PRIORITY_COLORS[priority.id]}
                        isAnimationActive={false}
                        maxBarSize={22}
                     />
                  ))}
               </BarChart>
            </ResponsiveContainer>
         </div>

         {/* Detail table */}
         <div className="flex-1 overflow-auto border-t mt-2">
            <table className="w-full text-sm">
               <thead className="sticky top-0 bg-container z-10">
                  <tr className="text-left text-muted-foreground">
                     <th className="font-medium px-4 py-2">{tCommon('status')}</th>
                     <th className="font-medium px-3 py-2 text-right">{t('issueCount')}</th>
                     {priorities.map((priority) => {
                        const Icon = priority.icon;
                        return (
                           <th key={priority.id} className="font-medium px-3 py-2">
                              <div className="flex items-center gap-1.5 whitespace-nowrap">
                                 <Icon className="size-3.5 text-muted-foreground" />
                                 <span className="hidden xl:inline">{priorityLabel(priority)}</span>
                              </div>
                           </th>
                        );
                     })}
                  </tr>
               </thead>
               <tbody>
                  {rows.map((row) => {
                     const Icon = row.status.icon;
                     const target = { columnId: 'status' as const, value: row.status.id };
                     const active = isActive(target);
                     return (
                        <tr
                           key={row.status.id}
                           onClick={() => toggle(target)}
                           className={cn(
                              'group border-t border-border/50 cursor-pointer transition-colors hover:bg-accent/50',
                              active && 'bg-accent hover:bg-accent'
                           )}
                        >
                           <td className="px-4 py-2">
                              <div className="flex items-center gap-2 whitespace-nowrap">
                                 <Icon />
                                 <span className="truncate max-w-28">{row.status.name}</span>
                                 <span className="text-[10px] px-1.5 py-0.5 rounded bg-background/80 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                    {active ? tCommon('clearFilter') : tCommon('filter')}
                                 </span>
                              </div>
                           </td>
                           <td className="px-3 py-2 text-right font-medium">{row.total}</td>
                           {priorities.map((priority) => (
                              <td
                                 key={priority.id}
                                 className="px-3 py-2 text-right text-muted-foreground"
                              >
                                 {row.byPriority[priority.id]}
                              </td>
                           ))}
                        </tr>
                     );
                  })}
               </tbody>
            </table>
         </div>

         <div className="shrink-0 border-t px-4 py-3">
            <button
               type="button"
               disabled
               title={t('workspaceWideDisplayDefaultsAre')}
               className="text-xs text-muted-foreground/50 cursor-not-allowed"
            >
               {tCommon('setDefaultForEveryone')}
            </button>
         </div>
      </div>
   );
}
