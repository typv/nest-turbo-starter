'use client';

import { type FormEvent, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { useCreateCost, useUpdateCost } from '@/hooks/queries/use-costs-query';
import { useProjects } from '@/hooks/queries/use-projects-query';
import {
   COST_KINDS,
   endDate,
   parseAmount,
   SHARED_COSTS,
   splitDate,
   startDate,
} from '@/lib/cost-report';
import type { CostBilling, CostItem, CostKind, ExchangeRate } from '@/services/costs.service';
import { AmountFields, emptyAmount } from './amount-fields';
import { CostDateFields } from './cost-date-fields';
import { useTranslations } from 'use-intl';

interface CostFormDialogProps {
   workspaceId: string;
   canManageShared: boolean;
   /** YYYY-MM-DD */
   today: string;
   rates: ExchangeRate[];
   /** Preselected project of a new cost. */
   projectId?: string;
   /** Edits this cost; its amounts are changed in the price dialog. */
   item?: CostItem;
   /** Opens with an end date already chosen. */
   isStopping?: boolean;
   onClose: () => void;
}

/** Mounted only while open, so its fields always start from the initial values. */
export function CostFormDialog({
   workspaceId,
   canManageShared,
   today,
   rates,
   projectId,
   item,
   isStopping = false,
   onClose,
}: CostFormDialogProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const { data: projects = [] } = useProjects(undefined, workspaceId);
   const create = useCreateCost();
   const update = useUpdateCost();
   const isPending = create.isPending || update.isPending;

   const [name, setName] = useState(item?.name ?? '');
   const [kind, setKind] = useState<CostKind>(item?.kind ?? 'monthly');
   const [owner, setOwner] = useState(
      item
         ? (item.project?.id ?? SHARED_COSTS)
         : (projectId ?? (canManageShared ? SHARED_COSTS : ''))
   );
   const [billing, setBilling] = useState<CostBilling>(item?.billing ?? 'prepaid');
   const savedStart = item ? (startDate(item) ?? '') : today;
   const hasUnknownDay = item !== undefined && !savedStart;
   const [start, setStart] = useState(savedStart);
   const [hasEnd, setHasEnd] = useState(isStopping || Boolean(item?.endMonth));
   const [end, setEnd] = useState(
      (item && endDate(item)) ?? (savedStart > today ? savedStart : today)
   );
   const [draft, setDraft] = useState(() => emptyAmount(rates));

   const amountMonth = splitDate(start || today).month;
   const amount = parseAmount(draft, amountMonth, rates);
   const isMonthly = kind === 'monthly';
   const lastDate = isMonthly && hasEnd ? end : null;
   const firstDate = start || (item && `${item.startMonth}-01`);
   const endsTooEarly = Boolean(lastDate && firstDate && lastDate < firstDate);
   const hasDates = (start || hasUnknownDay) && lastDate !== '' && !endsTooEarly;
   const canSubmit = name.trim() && owner && hasDates && (item || amount) && !isPending;

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (!canSubmit) return;
      const first = splitDate(start);
      const last = lastDate ? splitDate(lastDate) : null;
      const startTerms = { month: first.month, startDay: first.day };
      const details = {
         name: name.trim(),
         projectId: owner === SHARED_COSTS ? null : owner,
         billing: isMonthly ? billing : ('prepaid' as const),
         endMonth: last?.month ?? null,
         endDay: last?.day ?? null,
      };
      if (item) {
         // An unchanged start is left out: the 31st is shown as the last day of a short month.
         const changes = start === savedStart ? details : { ...details, ...startTerms };
         update.mutate({ id: item.id, changes }, { onSuccess: onClose });
      } else if (amount) {
         create.mutate(
            { ...details, ...startTerms, ...amount, workspaceId, kind },
            { onSuccess: onClose }
         );
      }
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
            <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
               <DialogHeader>
                  <DialogTitle>
                     {item ? (isStopping ? t('endCost') : t('editCost')) : t('addCost')}
                  </DialogTitle>
                  <DialogDescription>
                     {isStopping
                        ? t('monthsUpToTheLast')
                        : item
                          ? t('datesRecalculateMonths')
                          : t('aMonthlyCostIsCounted')}
                  </DialogDescription>
               </DialogHeader>
               <div className="space-y-2">
                  <Label htmlFor="cost-name">{tCommon('name')}</Label>
                  <Input
                     id="cost-name"
                     value={name}
                     onChange={(event) => setName(event.target.value)}
                     placeholder={t('vpsDomainAws')}
                     maxLength={255}
                     disabled={isPending}
                  />
               </div>
               <div className="space-y-2">
                  <Label htmlFor="cost-project">{tCommon('project')}</Label>
                  <Select value={owner} onValueChange={setOwner} disabled={isPending}>
                     <SelectTrigger id="cost-project">
                        <SelectValue placeholder={t('selectAProject')} />
                     </SelectTrigger>
                     <SelectContent>
                        {canManageShared && (
                           <SelectItem value={SHARED_COSTS}>
                              {t('sharedCostVisibleToOwners')}
                           </SelectItem>
                        )}
                        {projects.map((project) => (
                           <SelectItem key={project.id} value={project.id}>
                              {project.name}
                           </SelectItem>
                        ))}
                     </SelectContent>
                  </Select>
               </div>
               {!item && (
                  <>
                     <div className="space-y-2">
                        <Label htmlFor="cost-kind">{t('type')}</Label>
                        <Select
                           value={kind}
                           onValueChange={(value) => setKind(value as CostKind)}
                           disabled={isPending}
                        >
                           <SelectTrigger id="cost-kind">
                              <SelectValue />
                           </SelectTrigger>
                           <SelectContent>
                              {COST_KINDS.map((kind) => ({
                                 value: kind,
                                 label: tCatalog(`costKind.${kind}`),
                              })).map(({ value, label }) => (
                                 <SelectItem key={value} value={value}>
                                    {label}
                                 </SelectItem>
                              ))}
                           </SelectContent>
                        </Select>
                     </div>
                     <AmountFields
                        draft={draft}
                        onChange={setDraft}
                        month={amountMonth}
                        rates={rates}
                        disabled={isPending}
                     />
                  </>
               )}
               {isMonthly && (
                  <div className="space-y-2">
                     <Label htmlFor="cost-billing">{t('billing')}</Label>
                     <Select
                        value={billing}
                        onValueChange={(value) => setBilling(value as CostBilling)}
                        disabled={isPending}
                     >
                        <SelectTrigger id="cost-billing" aria-describedby="cost-billing-hint">
                           <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                           <SelectItem value="prepaid">{t('fullMonth')}</SelectItem>
                           <SelectItem value="on_demand">{t('onDemand')}</SelectItem>
                        </SelectContent>
                     </Select>
                     <p
                        id="cost-billing-hint"
                        aria-live="polite"
                        className="text-xs text-muted-foreground"
                     >
                        {billing === 'prepaid' ? t('fullMonthHint') : t('onDemandHint')}
                     </p>
                  </div>
               )}
               <CostDateFields
                  isMonthly={isMonthly}
                  billing={billing}
                  start={start}
                  onStartChange={setStart}
                  monthWithoutDay={hasUnknownDay ? item.startMonth : null}
                  hasEnd={hasEnd}
                  onHasEndChange={setHasEnd}
                  end={end}
                  onEndChange={setEnd}
                  endsTooEarly={endsTooEarly}
                  disabled={isPending}
               />
               <DialogFooter>
                  <Button type="button" variant="ghost" onClick={onClose}>
                     {tCommon('cancel')}
                  </Button>
                  <Button type="submit" disabled={!canSubmit}>
                     {isPending && <Loader2 className="size-3.5 animate-spin" />}
                     {tCommon('save')}
                  </Button>
               </DialogFooter>
            </form>
         </DialogContent>
      </Dialog>
   );
}
