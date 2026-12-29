'use client';

import { CircleDollarSign, CircleStop, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { priceInEffect, projectLabel, toVnd } from '@/lib/cost-report';
import type { CostItem } from '@/services/costs.service';
import { useTranslations } from 'use-intl';
import type { Translator } from '@/i18n/types';
import { useCostFormatters } from '@/i18n/use-formatters';

export interface CostActions {
   edit: (item: CostItem) => void;
   changePrice: (item: CostItem) => void;
   stop: (item: CostItem) => void;
   remove: (item: CostItem) => void;
}

function CostMenu({ item, actions }: { item: CostItem; actions: CostActions }) {
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const isMonthly = item.kind === 'monthly';
   // Non-modal: a modal menu that opens a dialog leaves the page unclickable.
   return (
      <DropdownMenu modal={false}>
         <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7 shrink-0">
               <MoreHorizontal className="size-4" />
               <span className="sr-only">{t('actionsForName', { name: item.name })}</span>
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => actions.edit(item)}>
               <Pencil className="size-4" />
               {tCommon('edit')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.changePrice(item)}>
               <CircleDollarSign className="size-4" />
               {isMonthly ? t('changePrice') : t('changeAmountOrMonth')}
            </DropdownMenuItem>
            {isMonthly && !item.endMonth && (
               <DropdownMenuItem onSelect={() => actions.stop(item)}>
                  <CircleStop className="size-4" />
                  {t('end')}
               </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(item)}>
               <Trash2 className="size-4" />
               {tCommon('delete')}
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}

/** Where a monthly cost stands, so an outdated price is easy to notice. */
function timing(
   item: CostItem,
   currentMonth: string,
   t: Translator<'workspace'>,
   formatMonth: (month: string) => string
) {
   if (item.kind === 'one_time') return formatMonth(item.startMonth);
   if (item.startMonth > currentMonth)
      return t('costStarts', { month: formatMonth(item.startMonth) });
   const since = t('costPriceSince', {
      month: formatMonth(priceInEffect(item, currentMonth).month),
   });
   if (!item.endMonth) return since;
   return item.endMonth < currentMonth
      ? t('costEndedAfter', { month: formatMonth(item.endMonth) })
      : `${since} · ${t('costUntil', { month: formatMonth(item.endMonth) })}`;
}

interface CostListProps {
   items: CostItem[];
   currentMonth: string;
   showProject: boolean;
   actions: CostActions;
}

export function CostList({ items, currentMonth, showProject, actions }: CostListProps) {
   const t = useTranslations('workspace');
   const tCatalog = useTranslations('catalog');
   const { formatMonth, formatVnd, formatOriginal } = useCostFormatters();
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
                           showProject && projectLabel(item.project, tCatalog),
                           tCatalog(`costKind.${item.kind}`),
                           timing(item, currentMonth, t, formatMonth),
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
