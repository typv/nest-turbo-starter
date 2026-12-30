'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { Lock, Wallet } from 'lucide-react';
import QueryErrorState from '@/components/common/query-error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useCostReport, useIsCostsHidden } from '@/hooks/queries/use-costs-query';
import {
   changeRows,
   chartRows,
   chartSeries,
   filterBills,
   groupCosts,
   type PendingCopy,
   projectOptions,
   toMonth,
} from '@/lib/cost-report';
import { cn } from '@/lib/utils';
import { ApiError } from '@/services/api-client';
import { type BillFile, type CostBill, costsService } from '@/services/costs.service';
import { canPreview, downloadFile, FilePreviewDialog } from '../documents/file-preview-dialog';
import { BillFormDialog } from './bill-form-dialog';
import { BillHistory } from './bill-history';
import type { BillActions } from './bill-list';
import { CopyBillsDialog } from './copy-bills-dialog';
import { CostChangeChart } from './cost-change-chart';
import { CostChart } from './cost-chart';
import { CostGroupCharts } from './cost-group-charts';
import { CostMonthTable } from './cost-month-table';
import { CostShareChart } from './cost-share-chart';
import { CostSummary } from './cost-summary';
import { CostToolbar } from './cost-toolbar';
import { DeleteBillDialog } from './delete-bill-dialog';
import { ExchangeRatesDialog } from './exchange-rates-dialog';
import { useCostView } from './use-cost-view';
import { useTranslations } from 'use-intl';

type OpenDialog =
   | { kind: 'rates' }
   | { kind: 'add'; month: string }
   | { kind: 'copy'; month: string; source: PendingCopy }
   | { kind: 'edit' | 'delete'; bill: CostBill }
   | { kind: 'file'; file: BillFile };

function Notice({
   icon: Icon,
   title,
   children,
}: {
   icon: typeof Wallet;
   title: string;
   children?: React.ReactNode;
}) {
   return (
      <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
         <Icon className="size-8 text-muted-foreground" aria-hidden />
         <p className="text-sm font-medium">{title}</p>
         {children}
      </div>
   );
}

function CostsSkeleton() {
   const t = useTranslations('workspace');

   return (
      <div className="space-y-4 p-4 sm:p-6" role="status" aria-label={t('loadingCosts')}>
         <Skeleton className="h-8 w-full max-w-md" />
         <div className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
         </div>
         <Skeleton className="h-80" />
      </div>
   );
}

/** Costs of the workspace, or of one project. */
export default function CostsView({ projectId }: { projectId?: string }) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');

   const { orgId } = useParams<{ orgId: string }>();
   const isHidden = useIsCostsHidden();
   const view = useCostView(Boolean(projectId));
   const [dialog, setDialog] = useState<OpenDialog | null>(null);
   const closeDialog = () => setDialog(null);

   const currentMonth = toMonth(new Date());
   const { data, error, isPending, isPlaceholderData, refetch } = useCostReport(
      { workspaceId: orgId, from: view.from, to: view.to, projectId },
      !isHidden
   );

   const { groupBy, projectId: projectFilter } = view;
   const shown = useMemo(() => {
      if (!data) return null;
      const projects = projectOptions(data.items, tCatalog);
      // The project in the URL may have no bill in this period.
      const activeProject = projects.some((option) => option.value === projectFilter)
         ? projectFilter
         : null;
      const bills = filterBills(data.items, activeProject);
      const groups = groupCosts(bills, groupBy, tCatalog);
      const series = chartSeries(groupCosts(data.items, groupBy, tCatalog), groups, tCatalog);
      return {
         projects,
         activeProject,
         bills,
         groups,
         series,
         rows: chartRows(data.months, groups, series),
         changes: changeRows(data.months, groups),
         colors: new Map(
            series.flatMap(({ groupKeys, color }) => groupKeys.map((key) => [key, color] as const))
         ),
      };
   }, [data, tCatalog, projectFilter, groupBy]);

   if (isHidden || (error instanceof ApiError && error.status === 403)) {
      return <Notice icon={Lock} title={t('youDontHaveAccessTo')} />;
   }
   if (error && !data) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.costs')}
            error={error}
            onRetry={() => void refetch()}
         />
      );
   }
   if (isPending || !shown) return <CostsSkeleton />;

   const { rates } = data;
   const editRates = data.canManageShared ? () => setDialog({ kind: 'rates' }) : undefined;
   const actions: BillActions = {
      add: (month) => setDialog({ kind: 'add', month }),
      copy: (month, source) => setDialog({ kind: 'copy', month, source }),
      edit: (bill) => setDialog({ kind: 'edit', bill }),
      remove: (bill) => setDialog({ kind: 'delete', bill }),
      openFile: (file) => {
         if (canPreview(file)) setDialog({ kind: 'file', file });
         else void downloadFile(file.id, costsService);
      },
   };

   return (
      <>
         <div className="space-y-4 p-4 sm:p-6">
            <CostToolbar
               view={{ ...view, projectId: shown.activeProject }}
               projects={projectId ? undefined : shown.projects}
               onEditRates={editRates}
               onAdd={() => actions.add(currentMonth)}
            />
            {data.items.length === 0 ? (
               <Notice icon={Wallet} title={t('noBillsInPeriod')}>
                  <p className="max-w-sm text-sm text-muted-foreground">
                     {t('recordBillsMonthly')}
                  </p>
               </Notice>
            ) : (
               <div
                  className={cn('space-y-4 transition-opacity', isPlaceholderData && 'opacity-60')}
                  aria-busy={isPlaceholderData}
               >
                  <CostSummary
                     months={data.months}
                     bills={shown.bills}
                     currentMonth={currentMonth}
                  />
                  {shown.groups.length > 0 && (
                     <>
                        <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
                           <CostChart rows={shown.rows} series={shown.series} />
                           <CostChangeChart
                              rows={shown.changes}
                              colors={shown.colors}
                              openMonth={
                                 data.months.at(-1) === currentMonth ? currentMonth : undefined
                              }
                           />
                        </div>
                        {shown.groups.length > 1 && (
                           <div className="grid items-start gap-4 xl:grid-cols-[2fr_3fr]">
                              <CostShareChart
                                 rows={shown.rows}
                                 series={shown.series}
                                 groupBy={groupBy}
                              />
                              <CostGroupCharts
                                 months={data.months}
                                 groups={shown.groups}
                                 groupBy={groupBy}
                                 colors={shown.colors}
                              />
                           </div>
                        )}
                        <CostMonthTable months={data.months} groups={shown.groups} />
                     </>
                  )}
               </div>
            )}
            <BillHistory
               month={view.historyMonth ?? currentMonth}
               currentMonth={currentMonth}
               projectId={projectId}
               projectFilter={shown.activeProject}
               actions={actions}
               onMonthChange={view.setHistoryMonth}
            />
         </div>

         {(dialog?.kind === 'add' || dialog?.kind === 'edit') && (
            <BillFormDialog
               workspaceId={data.workspaceId}
               canManageShared={data.canManageShared}
               rates={rates}
               projectId={projectId ?? shown.activeProject ?? undefined}
               month={dialog.kind === 'add' ? dialog.month : dialog.bill.month}
               bill={dialog.kind === 'edit' ? dialog.bill : undefined}
               onSaved={view.setHistoryMonth}
               onClose={closeDialog}
            />
         )}
         {dialog?.kind === 'copy' && (
            <CopyBillsDialog
               workspaceId={data.workspaceId}
               month={dialog.month}
               source={dialog.source}
               rates={rates}
               onClose={closeDialog}
            />
         )}
         {dialog?.kind === 'rates' && (
            <ExchangeRatesDialog
               workspaceId={data.workspaceId}
               rates={rates}
               currentMonth={currentMonth}
               onClose={closeDialog}
            />
         )}
         {dialog?.kind === 'delete' && (
            <DeleteBillDialog bill={dialog.bill} onClose={closeDialog} />
         )}
         {dialog?.kind === 'file' && (
            <FilePreviewDialog file={dialog.file} source={costsService} onClose={closeDialog} />
         )}
      </>
   );
}
