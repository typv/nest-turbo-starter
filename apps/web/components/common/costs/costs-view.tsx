'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { Lock, Plus, Wallet } from 'lucide-react';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCostReport, useIsCostsHidden } from '@/hooks/queries/use-costs-query';
import {
   chartRows,
   chartSeries,
   filterCosts,
   groupCosts,
   projectOptions,
   toDate,
} from '@/lib/cost-report';
import { cn } from '@/lib/utils';
import { ApiError } from '@/services/api-client';
import type { CostItem } from '@/services/costs.service';
import { CostChart } from './cost-chart';
import { CostFormDialog } from './cost-form-dialog';
import { type CostActions, CostList } from './cost-list';
import { CostMonthTable } from './cost-month-table';
import { CostPriceDialog } from './cost-price-dialog';
import { CostSummary } from './cost-summary';
import { CostToolbar } from './cost-toolbar';
import { DeleteCostDialog } from './delete-cost-dialog';
import { ExchangeRatesDialog } from './exchange-rates-dialog';
import { useCostView } from './use-cost-view';
import { useTranslations } from 'use-intl';

type OpenDialog =
   | { kind: 'create' | 'rates' }
   | { kind: 'edit' | 'stop' | 'price' | 'delete'; itemId: string };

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

   const today = toDate(new Date());
   const currentMonth = today.slice(0, 7);
   const { data, error, isPending, isPlaceholderData, refetch } = useCostReport(
      { workspaceId: orgId, from: view.from, to: view.to, projectId },
      !isHidden
   );

   const { groupBy, projectId: projectFilter, kind } = view;
   const shown = useMemo(() => {
      if (!data) return null;
      const projects = projectOptions(data.items, tCatalog);
      // The project in the URL may have lost its last cost.
      const activeProject = projects.some((option) => option.value === projectFilter)
         ? projectFilter
         : null;
      const items = filterCosts(data.items, { projectId: activeProject, kind });
      const groups = groupCosts(items, groupBy, tCatalog);
      const series = chartSeries(groupCosts(data.items, groupBy, tCatalog), groups, tCatalog);
      return {
         projects,
         activeProject,
         items,
         groups,
         series,
         rows: chartRows(data.months, groups, series),
      };
   }, [data, tCatalog, projectFilter, kind, groupBy]);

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

   // An older server does not send the rates yet.
   const rates = data.rates ?? [];
   const editRates = data.canManageShared ? () => setDialog({ kind: 'rates' }) : undefined;
   const actions: CostActions = {
      edit: (item) => setDialog({ kind: 'edit', itemId: item.id }),
      changePrice: (item) => setDialog({ kind: 'price', itemId: item.id }),
      stop: (item) => setDialog({ kind: 'stop', itemId: item.id }),
      remove: (item) => setDialog({ kind: 'delete', itemId: item.id }),
   };
   // Looked up on every render, so an open dialog follows the refreshed report.
   const target: CostItem | undefined =
      dialog && 'itemId' in dialog
         ? data.items.find((item) => item.id === dialog.itemId)
         : undefined;

   return (
      <>
         {data.items.length === 0 ? (
            <Notice icon={Wallet} title={t('noCostsYet')}>
               <p className="max-w-sm text-sm text-muted-foreground">{t('addAMonthlyCostSuch')}</p>
               <div className="flex flex-wrap justify-center gap-2">
                  {editRates && (
                     <Button size="sm" variant="outline" onClick={editRates}>
                        {t('exchangeRates')}
                     </Button>
                  )}
                  <Button size="sm" onClick={() => setDialog({ kind: 'create' })}>
                     <Plus className="size-4" />
                     {t('addCost')}
                  </Button>
               </div>
            </Notice>
         ) : (
            <div className="space-y-4 p-4 sm:p-6">
               <CostToolbar
                  view={{ ...view, projectId: shown.activeProject }}
                  projects={projectId ? undefined : shown.projects}
                  onEditRates={editRates}
                  onAdd={() => setDialog({ kind: 'create' })}
               />
               <div
                  className={cn('space-y-4 transition-opacity', isPlaceholderData && 'opacity-60')}
                  aria-busy={isPlaceholderData}
               >
                  <CostSummary
                     months={data.months}
                     items={shown.items}
                     currentMonth={currentMonth}
                  />
                  {shown.groups.length > 0 ? (
                     <>
                        <CostChart rows={shown.rows} series={shown.series} />
                        <CostMonthTable months={data.months} groups={shown.groups} />
                     </>
                  ) : (
                     <p className="rounded-lg border px-4 py-12 text-center text-sm text-muted-foreground">
                        {t('noCostsMatchThisPeriod')}
                     </p>
                  )}
                  {shown.items.length > 0 && (
                     <section className="space-y-2">
                        <h2 className="text-sm font-medium">{t('allCosts')}</h2>
                        <CostList
                           items={shown.items}
                           today={today}
                           rates={rates}
                           showProject={!projectId}
                           actions={actions}
                        />
                     </section>
                  )}
               </div>
            </div>
         )}

         {dialog?.kind === 'create' && (
            <CostFormDialog
               workspaceId={data.workspaceId}
               canManageShared={data.canManageShared}
               today={today}
               rates={rates}
               projectId={projectId}
               onClose={closeDialog}
            />
         )}
         {target && (dialog?.kind === 'edit' || dialog?.kind === 'stop') && (
            <CostFormDialog
               workspaceId={data.workspaceId}
               canManageShared={data.canManageShared}
               today={today}
               rates={rates}
               item={target}
               isStopping={dialog.kind === 'stop'}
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
         {target && dialog?.kind === 'price' && (
            <CostPriceDialog
               item={target}
               currentMonth={currentMonth}
               rates={rates}
               onClose={closeDialog}
            />
         )}
         {target && dialog?.kind === 'delete' && (
            <DeleteCostDialog item={target} onClose={closeDialog} />
         )}
      </>
   );
}
