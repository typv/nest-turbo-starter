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
   endDate,
   exchangeRateOf,
   priceInEffect,
   projectLabel,
   startDate,
   toVnd,
} from '@/lib/cost-report';
import type { CostItem, ExchangeRate } from '@/services/costs.service';
import { useTranslations } from 'use-intl';
import type { Translator } from '@/i18n/types';
import { useCostFormatters } from '@/i18n/use-formatters';

type CostFormatters = ReturnType<typeof useCostFormatters>;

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
            <Button
               variant="ghost"
               size="icon"
               className="size-7 shrink-0"
               aria-label={t('actionsForName', { name: item.name })}
            >
               <MoreHorizontal className="size-4" />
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
   today: string,
   t: Translator<'workspace'>,
   { formatDate, formatMonth }: Pick<CostFormatters, 'formatDate' | 'formatMonth'>
) {
   const currentMonth = today.slice(0, 7);
   const starts = startDate(item);
   const start = starts ? formatDate(starts) : formatMonth(item.startMonth);
   const end = endDate(item);
   if (item.kind === 'one_time') return start;
   if ((starts ?? `${item.startMonth}-01`) > today) return t('costStarts', { month: start });
   const since = t('costPriceSince', {
      month: formatMonth(priceInEffect(item, currentMonth).month),
   });
   if (!end) return since;
   return end < today
      ? t('costEndedAfter', { month: formatDate(end) })
      : `${since} · ${t('costUntil', { month: formatDate(end) })}`;
}

function billingLabel(item: CostItem, t: Translator<'workspace'>) {
   if (item.kind !== 'monthly') return null;
   if (item.billing === 'on_demand') return t('onDemand');
   return item.startDay ? t('costPaidOnDay', { day: item.startDay }) : null;
}

interface CostListProps {
   items: CostItem[];
   /** YYYY-MM-DD */
   today: string;
   rates: ExchangeRate[];
   showProject: boolean;
   actions: CostActions;
}

export function CostList({ items, today, rates, showProject, actions }: CostListProps) {
   const t = useTranslations('workspace');
   const tCatalog = useTranslations('catalog');
   const formatters = useCostFormatters();
   const { formatVnd, formatOriginal } = formatters;
   return (
      <ul className="divide-y rounded-lg border">
         {items.map((item) => {
            const lastMonth = item.endMonth ?? today.slice(0, 7);
            const month =
               item.kind === 'one_time' || item.startMonth > lastMonth
                  ? item.startMonth
                  : lastMonth;
            const price = priceInEffect(item, month);
            const rate = exchangeRateOf(price, month, rates);
            const amount = formatVnd(toVnd(price, month, rates));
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
                           billingLabel(item, t),
                           timing(item, today, t, formatters),
                        ]
                           .filter(Boolean)
                           .join(' · ')}
                     </div>
                  </div>
                  <div className="max-w-1/2 shrink-0 text-right text-sm tabular-nums">
                     {item.kind === 'monthly' ? t('amountPerMonth', { amount }) : amount}
                     {price.currency === 'USD' && (
                        <div className="text-xs text-muted-foreground">
                           {formatOriginal(price)} × {rate === null ? '—' : formatVnd(rate)}
                           {rates.length > 0 && price.exchangeRate !== null && (
                              <> · {t('ownRate')}</>
                           )}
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
