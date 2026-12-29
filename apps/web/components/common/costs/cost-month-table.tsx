'use client';

import {
   Table,
   TableBody,
   TableCell,
   TableFooter,
   TableHead,
   TableHeader,
   TableRow,
} from '@/components/ui/table';
import { type CostGroup, formatMonth, formatVnd, monthTotal } from '@/lib/cost-report';

const NAME_CELL = 'sticky left-0 max-w-40 truncate bg-container sm:max-w-64';
const NUMBER_CELL = 'text-right tabular-nums whitespace-nowrap';

/** Every group in full; the chart folds the small ones together. */
export function CostMonthTable({ months, groups }: { months: string[]; groups: CostGroup[] }) {
   return (
      <div className="overflow-hidden rounded-lg border">
         <Table aria-label="Chi phí theo tháng">
            <TableHeader>
               <TableRow>
                  <TableHead scope="col" className={NAME_CELL}>
                     Nhóm
                  </TableHead>
                  {months.map((month) => (
                     <TableHead key={month} scope="col" className={NUMBER_CELL}>
                        {formatMonth(month)}
                     </TableHead>
                  ))}
                  <TableHead scope="col" className={NUMBER_CELL}>
                     Tổng
                  </TableHead>
               </TableRow>
            </TableHeader>
            <TableBody>
               {groups.map((group) => (
                  <TableRow key={group.key}>
                     <TableHead scope="row" className={NAME_CELL} title={group.label}>
                        {group.label}
                     </TableHead>
                     {months.map((month) => (
                        <TableCell key={month} className={NUMBER_CELL}>
                           {group.byMonth.has(month) ? formatVnd(group.byMonth.get(month)!) : '—'}
                        </TableCell>
                     ))}
                     <TableCell className={NUMBER_CELL}>{formatVnd(group.total)}</TableCell>
                  </TableRow>
               ))}
            </TableBody>
            <TableFooter className="bg-transparent">
               <TableRow>
                  <TableHead scope="row" className={NAME_CELL}>
                     Tổng
                  </TableHead>
                  {months.map((month) => (
                     <TableCell key={month} className={NUMBER_CELL}>
                        {formatVnd(monthTotal(groups, month))}
                     </TableCell>
                  ))}
                  <TableCell className={NUMBER_CELL}>
                     {formatVnd(groups.reduce((sum, group) => sum + group.total, 0))}
                  </TableCell>
               </TableRow>
            </TableFooter>
         </Table>
      </div>
   );
}
