const TICK = { fontSize: 11, fill: 'var(--muted-foreground)' };

export const MONTH_AXIS = {
   dataKey: 'month',
   tick: TICK,
   axisLine: { stroke: 'var(--border)' },
   tickLine: false,
   minTickGap: 8,
};

export const VALUE_AXIS = { width: 56, tick: TICK, axisLine: false, tickLine: false };

export const TOOLTIP_CURSOR = { fill: 'var(--accent)', opacity: 0.6 };

export function TooltipCard({
   title,
   value,
   children,
}: {
   title: string;
   value: string;
   children?: React.ReactNode;
}) {
   return (
      <div className="max-w-72 rounded-md border bg-popover p-3 text-xs text-popover-foreground shadow-md">
         <div className="flex justify-between gap-6">
            <span className="text-muted-foreground">{title}</span>
            <span className="font-semibold tabular-nums">{value}</span>
         </div>
         {children && <div className="mt-2">{children}</div>}
      </div>
   );
}
