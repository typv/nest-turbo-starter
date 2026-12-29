'use client';

import { CircleDollarSign, CircleStop, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
   COST_KIND_LABELS,
   formatMonth,
   formatOriginal,
   formatVnd,
   priceInEffect,
   projectLabel,
   toVnd,
} from '@/lib/cost-report';
import type { CostItem } from '@/services/costs.service';

export interface CostActions {
   edit: (item: CostItem) => void;
   changePrice: (item: CostItem) => void;
   stop: (item: CostItem) => void;
   remove: (item: CostItem) => void;
}

function CostMenu({ item, actions }: { item: CostItem; actions: CostActions }) {
   const isMonthly = item.kind === 'monthly';
   // Non-modal: a modal menu that opens a dialog leaves the page unclickable.
   return (
      <DropdownMenu modal={false}>
         <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7 shrink-0">
               <MoreHorizontal className="size-4" />
               <span className="sr-only">Thao tác với {item.name}</span>
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => actions.edit(item)}>
               <Pencil className="size-4" />
               Sửa
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.changePrice(item)}>
               <CircleDollarSign className="size-4" />
               {isMonthly ? 'Đổi giá' : 'Đổi số tiền hoặc tháng'}
            </DropdownMenuItem>
            {isMonthly && !item.endMonth && (
               <DropdownMenuItem onSelect={() => actions.stop(item)}>
                  <CircleStop className="size-4" />
                  Ngừng
               </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(item)}>
               <Trash2 className="size-4" />
               Xoá
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}

/** Where a monthly cost stands, so an outdated price is easy to notice. */
function timing(item: CostItem, currentMonth: string) {
   if (item.kind === 'one_time') return `Tháng ${formatMonth(item.startMonth)}`;
   if (item.startMonth > currentMonth) return `Bắt đầu từ ${formatMonth(item.startMonth)}`;
   const since = `Giá từ ${formatMonth(priceInEffect(item, currentMonth).month)}`;
   if (!item.endMonth) return since;
   return item.endMonth < currentMonth
      ? `Đã ngừng sau ${formatMonth(item.endMonth)}`
      : `${since} · Đến hết ${formatMonth(item.endMonth)}`;
}

interface CostListProps {
   items: CostItem[];
   currentMonth: string;
   showProject: boolean;
   actions: CostActions;
}

export function CostList({ items, currentMonth, showProject, actions }: CostListProps) {
   return (
      <ul className="divide-y rounded-lg border">
         {items.map((item) => {
            const price = priceInEffect(item, item.endMonth ?? currentMonth);
            return (
               <li key={item.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                     <div className="truncate text-sm font-medium" title={item.name}>
                        {item.name}
                     </div>
                     <div className="text-xs text-muted-foreground break-words">
                        {[
                           showProject && projectLabel(item.project),
                           COST_KIND_LABELS[item.kind],
                           timing(item, currentMonth),
                        ]
                           .filter(Boolean)
                           .join(' · ')}
                     </div>
                  </div>
                  <div className="shrink-0 text-right text-sm tabular-nums">
                     {formatVnd(toVnd(price))}
                     {price.currency === 'USD' && (
                        <div className="text-xs text-muted-foreground">
                           {formatOriginal(price)} × {formatVnd(price.exchangeRate)}
                        </div>
                     )}
                  </div>
                  {item.project?.deleted ? (
                     <span className="size-7 shrink-0" />
                  ) : (
                     <CostMenu item={item} actions={actions} />
                  )}
               </li>
            );
         })}
      </ul>
   );
}
