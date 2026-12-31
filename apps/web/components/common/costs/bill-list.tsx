'use client';

import { Copy, MoreHorizontal, Paperclip, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
   exchangeRateOf,
   openableProjectId,
   type MonthSection,
   type PendingCopy,
   projectLabel,
} from '@/lib/cost-report';
import { previousMonth } from '@/lib/exchange-rates';
import type { BillFile, CostBill, ExchangeRate } from '@/services/costs.service';
import { parseISO } from 'date-fns';
import { useTranslations } from 'use-intl';
import { useCostFormatters, useFormatters } from '@/i18n/use-formatters';
import { ProjectCostsLink } from './project-costs-link';

export interface BillActions {
   add: (month: string) => void;
   copy: (month: string, source: PendingCopy) => void;
   edit: (bill: CostBill) => void;
   remove: (bill: CostBill) => void;
   openFile: (file: BillFile) => void;
}

function BillMenu({ bill, actions }: { bill: CostBill; actions: BillActions }) {
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   // Non-modal: a modal menu that opens a dialog leaves the page unclickable.
   return (
      <DropdownMenu modal={false}>
         <DropdownMenuTrigger asChild>
            <Button
               variant="ghost"
               size="icon"
               className="size-7 shrink-0"
               aria-label={t('actionsForName', { name: bill.name })}
            >
               <MoreHorizontal className="size-4" />
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => actions.edit(bill)}>
               <Pencil className="size-4" />
               {tCommon('edit')}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(bill)}>
               <Trash2 className="size-4" />
               {tCommon('delete')}
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}

interface MonthBillsProps {
   section: MonthSection;
   rates: ExchangeRate[];
   showProject: boolean;
   actions: BillActions;
}

function BillRow({
   bill,
   rates,
   showProject,
   actions,
}: Omit<MonthBillsProps, 'section'> & { bill: CostBill }) {
   const t = useTranslations('workspace');
   const tCatalog = useTranslations('catalog');
   const { formatVnd, formatOriginal } = useCostFormatters();
   const { formatDate } = useFormatters();
   const rate = exchangeRateOf(bill, bill.month, rates);

   return (
      <li className="flex items-start gap-3 px-4 py-2.5">
         <div className="min-w-0 flex-1 space-y-1">
            <div className="truncate text-sm font-medium" title={bill.name}>
               {bill.name}
            </div>
            {bill.paymentDate && (
               <div className="text-xs text-muted-foreground">
                  {t('paidOn', { date: formatDate(parseISO(bill.paymentDate), 'MMM d, yyyy') })}
               </div>
            )}
            {showProject && (
               <div className="text-xs text-muted-foreground break-words">
                  <ProjectCostsLink
                     projectId={openableProjectId(bill)}
                     name={projectLabel(bill.project, tCatalog)}
                  />
               </div>
            )}
            {bill.note && (
               <p className="text-xs text-muted-foreground break-words whitespace-pre-line">
                  {bill.note}
               </p>
            )}
            {bill.files.length > 0 && (
               <ul className="flex flex-wrap gap-1.5" aria-label={t('evidence')}>
                  {bill.files.map((file) => (
                     <li key={file.id} className="min-w-0 max-w-full">
                        <Button
                           variant="outline"
                           size="xs"
                           className="max-w-60 font-normal"
                           title={file.name}
                           onClick={() => actions.openFile(file)}
                        >
                           <Paperclip className="size-3 shrink-0" />
                           <span className="truncate">{file.name}</span>
                        </Button>
                     </li>
                  ))}
               </ul>
            )}
         </div>
         <div className="max-w-1/2 shrink-0 text-right text-sm tabular-nums">
            {formatVnd(bill.vnd)}
            {bill.currency === 'USD' && (
               <div className="text-xs text-muted-foreground">
                  {formatOriginal(bill)} × {rate === null ? '—' : formatVnd(rate)}
               </div>
            )}
         </div>
         {bill.project?.deleted ? (
            <span className="size-7 shrink-0" />
         ) : (
            <BillMenu bill={bill} actions={actions} />
         )}
      </li>
   );
}

function PendingRow({
   month,
   source,
   showProject,
   onCopy,
}: {
   month: string;
   source: PendingCopy;
   showProject: boolean;
   onCopy: () => void;
}) {
   const t = useTranslations('workspace');
   const tCatalog = useTranslations('catalog');
   const { formatMonth } = useCostFormatters();
   const before = formatMonth(previousMonth(month));

   return (
      <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-dashed px-4 py-2.5">
         <div className="min-w-0 flex-1 basis-48 text-xs text-muted-foreground">
            {showProject && (
               <span className="font-medium">
                  <ProjectCostsLink
                     projectId={openableProjectId(source)}
                     name={projectLabel(source.project, tCatalog)}
                  />
                  {' · '}
               </span>
            )}
            {t('notRecordedYet', { names: source.bills.map(({ name }) => name).join(', ') })}
         </div>
         <Button size="xs" variant="outline" onClick={onCopy}>
            <Copy className="size-3.5" />
            {t('copyFromMonth', { month: before })}
         </Button>
      </li>
   );
}

/** The bills of one month. A month without bills says so instead of showing an estimate. */
export function MonthBills({
   section: { month, bills, total, pending },
   rates,
   showProject,
   actions,
}: MonthBillsProps) {
   const t = useTranslations('workspace');
   const { formatMonth, formatVnd } = useCostFormatters();

   return (
      <section aria-labelledby={`bills-${month}`} className="space-y-2">
         <div className="flex items-center gap-2">
            <h2 id={`bills-${month}`} className="text-sm font-medium">
               {formatMonth(month)}
            </h2>
            {bills.length > 0 && (
               <span className="text-sm text-muted-foreground tabular-nums">
                  {formatVnd(total)}
               </span>
            )}
            <Button
               size="icon"
               variant="ghost"
               className="ml-auto size-7"
               aria-label={t('addBillToMonth', { month: formatMonth(month) })}
               onClick={() => actions.add(month)}
            >
               <Plus className="size-4" />
            </Button>
         </div>
         <ul className="divide-y rounded-lg border">
            {bills.map((bill) => (
               <BillRow
                  key={bill.id}
                  bill={bill}
                  rates={rates}
                  showProject={showProject}
                  actions={actions}
               />
            ))}
            {bills.length === 0 && (
               <li className="px-4 py-2.5 text-sm text-muted-foreground">{t('noBillsInMonth')}</li>
            )}
            {pending.map((source) => (
               <PendingRow
                  key={source.project?.id ?? 'shared'}
                  month={month}
                  source={source}
                  showProject={showProject}
                  onCopy={() => actions.copy(month, source)}
               />
            ))}
         </ul>
      </section>
   );
}
