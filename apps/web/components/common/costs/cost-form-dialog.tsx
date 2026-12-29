'use client';

import { type FormEvent, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { COST_KINDS, parseAmount, SHARED_COSTS } from '@/lib/cost-report';
import type { CostItem, CostKind } from '@/services/costs.service';
import { AmountFields, EMPTY_AMOUNT } from './amount-fields';
import { MonthSelect } from './month-select';
import { useTranslations } from 'use-intl';
import { useCostFormatters } from '@/i18n/use-formatters';

interface CostFormDialogProps {
   workspaceId: string;
   canManageShared: boolean;
   currentMonth: string;
   /** Preselected project of a new cost. */
   projectId?: string;
   /** Edits this cost; its amounts are changed in the price dialog. */
   item?: CostItem;
   /** Opens with an end month already chosen. */
   isStopping?: boolean;
   onClose: () => void;
}

/** Mounted only while open, so its fields always start from the initial values. */
export function CostFormDialog({
   workspaceId,
   canManageShared,
   currentMonth,
   projectId,
   item,
   isStopping = false,
   onClose,
}: CostFormDialogProps) {
   const tCatalog = useTranslations('catalog');
   const { formatMonth } = useCostFormatters();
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
   const [month, setMonth] = useState(item?.startMonth ?? currentMonth);
   const [hasEnd, setHasEnd] = useState(isStopping || Boolean(item?.endMonth));
   const [endMonth, setEndMonth] = useState(
      item?.endMonth ?? (item && item.startMonth > currentMonth ? item.startMonth : currentMonth)
   );
   const [draft, setDraft] = useState(EMPTY_AMOUNT);

   const amount = parseAmount(draft);
   const isMonthly = kind === 'monthly';
   const lastMonth = isMonthly && hasEnd ? endMonth : null;
   const endsTooEarly = lastMonth !== null && lastMonth < month;
   const canSubmit = name.trim() && owner && !endsTooEarly && (item || amount) && !isPending;

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (!canSubmit) return;
      const details = {
         name: name.trim(),
         projectId: owner === SHARED_COSTS ? null : owner,
         endMonth: lastMonth,
      };
      if (item) {
         update.mutate({ id: item.id, changes: details }, { onSuccess: onClose });
      } else if (amount) {
         create.mutate({ ...details, ...amount, workspaceId, kind, month }, { onSuccess: onClose });
      }
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
            <form onSubmit={handleSubmit} className="space-y-4">
               <DialogHeader>
                  <DialogTitle>
                     {item ? (isStopping ? t('endCost') : t('editCost')) : t('addCost')}
                  </DialogTitle>
                  <DialogDescription>
                     {item ? t('monthsUpToTheLast') : t('aMonthlyCostIsCounted')}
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
                     <AmountFields draft={draft} onChange={setDraft} disabled={isPending} />
                     <div className="space-y-2">
                        <Label htmlFor="cost-month">
                           {isMonthly ? t('firstMonth') : t('monthPaid')}
                        </Label>
                        <MonthSelect
                           id="cost-month"
                           label={isMonthly ? t('firstMonth') : t('monthPaid')}
                           value={month}
                           onChange={setMonth}
                           disabled={isPending}
                        />
                     </div>
                  </>
               )}
               {isMonthly && (
                  <div className="space-y-2">
                     <div className="flex items-center gap-2">
                        <Checkbox
                           id="cost-has-end"
                           checked={hasEnd}
                           onCheckedChange={(checked) => setHasEnd(checked === true)}
                           disabled={isPending}
                        />
                        <Label htmlFor="cost-has-end">{t('hasALastMonth')}</Label>
                     </div>
                     {hasEnd && (
                        <>
                           <MonthSelect
                              id="cost-end-month"
                              label={t('lastMonth')}
                              value={endMonth}
                              onChange={setEndMonth}
                              disabled={isPending}
                           />
                           <p
                              className={
                                 endsTooEarly
                                    ? 'text-xs text-destructive'
                                    : 'text-xs text-muted-foreground'
                              }
                           >
                              {endsTooEarly
                                 ? t('cannotBeBeforeTheFirst', { month: formatMonth(month) })
                                 : t('countedThroughEndMonthThen', {
                                      endMonth: formatMonth(endMonth),
                                   })}
                           </p>
                        </>
                     )}
                  </div>
               )}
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
