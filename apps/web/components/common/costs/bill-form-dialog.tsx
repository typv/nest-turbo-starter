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
import { Textarea } from '@/components/ui/textarea';
import { useSaveBill } from '@/hooks/queries/use-costs-query';
import { useProjects } from '@/hooks/queries/use-projects-query';
import { parseAmount, SHARED_COSTS } from '@/lib/cost-report';
import type { CostBill, ExchangeRate } from '@/services/costs.service';
import { AmountFields, emptyAmount, toAmountDraft } from './amount-fields';
import { BillFilesField, MAX_BILL_FILES, type NewFile } from './bill-files-field';
import { MonthSelect } from './month-select';
import { ProjectCombobox } from './project-combobox';
import { useTranslations } from 'use-intl';

interface BillFormDialogProps {
   workspaceId: string;
   canManageShared: boolean;
   rates: ExchangeRate[];
   /** Preselected month of a new bill. */
   month: string;
   /** Preselected project of a new bill. */
   projectId?: string;
   /** Edits this bill. */
   bill?: CostBill;
   /** Receives the month of the bill. */
   onSaved: (month: string) => void;
   onClose: () => void;
}

/** Mounted only while open, so its fields always start from the initial values. */
export function BillFormDialog({
   workspaceId,
   canManageShared,
   rates,
   month: initialMonth,
   projectId,
   bill,
   onSaved,
   onClose,
}: BillFormDialogProps) {
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const { data: projects = [] } = useProjects(undefined, workspaceId);
   const save = useSaveBill();
   const isPending = save.isPending;

   /** Set once a new bill is saved, so sending its files again never adds a second bill. */
   const [savedId, setSavedId] = useState(bill?.id ?? null);
   const [name, setName] = useState(bill?.name ?? '');
   const [owner, setOwner] = useState(
      bill ? (bill.project?.id ?? SHARED_COSTS) : (projectId ?? '')
   );
   const [month, setMonth] = useState(bill?.month ?? initialMonth);
   const [draft, setDraft] = useState(() =>
      bill ? toAmountDraft(bill, rates) : emptyAmount(rates)
   );
   const [note, setNote] = useState(bill?.note ?? '');
   const [savedFiles, setSavedFiles] = useState(bill?.files ?? []);
   const [removedFileIds, setRemovedFileIds] = useState<string[]>([]);
   const [newFiles, setNewFiles] = useState<NewFile[]>([]);

   const keptFiles = savedFiles.filter(({ id }) => !removedFileIds.includes(id));
   // A project from the filter may have been deleted since its last bill.
   const hasOwner = owner === SHARED_COSTS || projects.some(({ id }) => id === owner);
   const amount = parseAmount(draft, month, rates);
   const canSubmit =
      name.trim() &&
      hasOwner &&
      amount &&
      keptFiles.length + newFiles.length <= MAX_BILL_FILES &&
      !isPending;

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (!canSubmit) return;
      save.mutate(
         {
            workspaceId,
            id: savedId,
            bill: {
               ...amount,
               name: name.trim(),
               note: note.trim() || null,
               projectId: owner === SHARED_COSTS ? null : owner,
               month,
            },
            files: newFiles.map(({ file }) => file),
            removedFileIds,
         },
         {
            onSuccess: ({ billId, uploaded, failed, failedRemovals }) => {
               onSaved(month);
               if (failed.length + failedRemovals.length === 0) return onClose();
               setSavedId(billId);
               setSavedFiles([
                  ...savedFiles.filter(
                     ({ id }) => !removedFileIds.includes(id) || failedRemovals.includes(id)
                  ),
                  ...uploaded,
               ]);
               setRemovedFileIds(failedRemovals);
               setNewFiles(
                  failed.map(({ file, error }) => ({ key: crypto.randomUUID(), file, error }))
               );
            },
         }
      );
   };

   return (
      <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
         <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
            <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
               <DialogHeader>
                  <DialogTitle>{bill ? t('editBill') : t('addBill')}</DialogTitle>
                  <DialogDescription>{t('billCountsInItsMonth')}</DialogDescription>
               </DialogHeader>
               <div className="space-y-2">
                  <Label htmlFor="bill-project">{tCommon('project')}</Label>
                  <ProjectCombobox
                     id="bill-project"
                     value={owner}
                     options={[
                        ...(canManageShared
                           ? [{ value: SHARED_COSTS, label: t('sharedCostVisibleToOwners') }]
                           : []),
                        ...projects.map(({ id, name }) => ({ value: id, label: name })),
                     ]}
                     placeholder={t('selectAProject')}
                     disabled={isPending}
                     className="w-full"
                     onChange={setOwner}
                  />
               </div>
               <div className="space-y-2">
                  <Label htmlFor="bill-month">{t('month')}</Label>
                  <MonthSelect
                     id="bill-month"
                     label={t('month')}
                     value={month}
                     onChange={setMonth}
                     disabled={isPending}
                  />
               </div>
               <div className="space-y-2">
                  <Label htmlFor="bill-name">{tCommon('name')}</Label>
                  <Input
                     id="bill-name"
                     value={name}
                     onChange={(event) => setName(event.target.value)}
                     placeholder={t('vpsDomainAws')}
                     maxLength={255}
                     disabled={isPending}
                  />
               </div>
               <AmountFields
                  draft={draft}
                  onChange={setDraft}
                  month={month}
                  rates={rates}
                  disabled={isPending}
               />
               <div className="space-y-2">
                  <Label htmlFor="bill-note">{t('noteOptional')}</Label>
                  <Textarea
                     id="bill-note"
                     value={note}
                     onChange={(event) => setNote(event.target.value)}
                     placeholder={t('billNotePlaceholder')}
                     maxLength={2000}
                     disabled={isPending}
                  />
               </div>
               <BillFilesField
                  saved={keptFiles}
                  added={newFiles}
                  onAdd={(files) =>
                     setNewFiles((current) => [
                        ...current,
                        ...files.map((file) => ({ key: crypto.randomUUID(), file })),
                     ])
                  }
                  onRemoveSaved={(id) => setRemovedFileIds((current) => [...current, id])}
                  onRemoveAdded={(key) =>
                     setNewFiles((current) => current.filter((entry) => entry.key !== key))
                  }
                  disabled={isPending}
               />
               <DialogFooter>
                  <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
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
