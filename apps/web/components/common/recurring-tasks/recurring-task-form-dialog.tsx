'use client';

import { type FormEvent, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'use-intl';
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
import { Textarea } from '@/components/ui/textarea';
import {
   useCreateRecurringTask,
   useUpdateRecurringTask,
} from '@/hooks/queries/use-recurring-tasks-query';
import { useReturnFocus } from '@/hooks/use-return-focus';
import { useFormatters } from '@/i18n/use-formatters';
import {
   FREQUENCIES,
   lastDueDay,
   type RecurringTaskForm,
   toTaskDetails,
} from '@/lib/recurring-tasks';
import type { RecurringFrequency, RecurringTask } from '@/services/recurring-tasks.service';

/** Every month has this day. */
const SHORTEST_MONTH = 28;

const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);

interface ChoiceProps<T extends string | number> {
   id: string;
   label: string;
   value: T;
   options: { value: T; label: string }[];
   onChange: (value: T) => void;
   disabled: boolean;
   hint?: string;
}

function Choice<T extends string | number>({
   id,
   label,
   value,
   options,
   onChange,
   disabled,
   hint,
}: ChoiceProps<T>) {
   return (
      <div className="min-w-0 space-y-2">
         <Label htmlFor={id}>{label}</Label>
         <Select
            value={String(value)}
            onValueChange={(chosen) => {
               const option = options.find((item) => String(item.value) === chosen);
               if (option) onChange(option.value);
            }}
            disabled={disabled}
         >
            <SelectTrigger id={id} className="w-full" aria-describedby={hint && `${id}-hint`}>
               <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-64">
               {options.map((option) => (
                  <SelectItem key={option.value} value={String(option.value)}>
                     {option.label}
                  </SelectItem>
               ))}
            </SelectContent>
         </Select>
         {hint && (
            <p id={`${id}-hint`} className="text-xs text-muted-foreground">
               {hint}
            </p>
         )}
      </div>
   );
}

interface RecurringTaskFormDialogProps {
   workspaceId: string;
   /** Edits this task instead of creating one. */
   task?: RecurringTask;
   onClose: () => void;
}

/** Mounted only while open, so its fields always start from the initial values. */
export function RecurringTaskFormDialog({
   workspaceId,
   task,
   onClose,
}: RecurringTaskFormDialogProps) {
   const t = useTranslations('recurringTasks');
   const tCommon = useTranslations('common');
   const { formatDate } = useFormatters();
   const returnFocus = useReturnFocus();
   const create = useCreateRecurringTask(workspaceId);
   const update = useUpdateRecurringTask(task?.id ?? '');
   const isPending = create.isPending || update.isPending;

   const [form, setForm] = useState<RecurringTaskForm>({
      name: task?.name ?? '',
      note: task?.note ?? '',
      frequency: task?.frequency ?? 'monthly',
      dueMonth: task?.dueMonth ?? 1,
      dueDay: task?.dueDay ?? 1,
   });
   const change = (changes: Partial<RecurringTaskForm>) => setForm({ ...form, ...changes });
   const { frequency, dueMonth } = form;
   const details = toTaskDetails(form);
   const canSubmit = Boolean(details.name) && !isPending;

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (!canSubmit) return;
      if (task) update.mutate(details, { onSuccess: onClose });
      else create.mutate({ ...details, frequency }, { onSuccess: onClose });
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent
            className="max-h-[90svh] overflow-y-auto sm:max-w-md"
            onCloseAutoFocus={returnFocus}
         >
            <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
               <DialogHeader>
                  <DialogTitle>{task ? t('editTask') : t('newTask')}</DialogTitle>
                  <DialogDescription>{t('formDescription')}</DialogDescription>
               </DialogHeader>
               <div className="space-y-2">
                  <Label htmlFor="recurring-task-name">{t('name')}</Label>
                  <Input
                     id="recurring-task-name"
                     value={form.name}
                     onChange={(event) => change({ name: event.target.value })}
                     placeholder={t('namePlaceholder')}
                     maxLength={120}
                     disabled={isPending}
                  />
               </div>
               <div className="space-y-2">
                  <Label htmlFor="recurring-task-note">{t('note')}</Label>
                  <Textarea
                     id="recurring-task-note"
                     value={form.note}
                     onChange={(event) => change({ note: event.target.value })}
                     placeholder={t('notePlaceholder')}
                     maxLength={2000}
                     disabled={isPending}
                  />
               </div>
               <Choice<RecurringFrequency>
                  id="recurring-task-frequency"
                  label={t('frequency')}
                  value={frequency}
                  options={FREQUENCIES.map((value) => ({ value, label: t(value) }))}
                  onChange={(value) => change({ frequency: value })}
                  disabled={isPending || Boolean(task)}
                  hint={task && t('frequencyFixed')}
               />
               {frequency !== 'daily' && (
                  <div className="grid grid-cols-2 items-start gap-2">
                     {frequency === 'yearly' && (
                        <Choice
                           id="recurring-task-month"
                           label={t('dueMonth')}
                           value={dueMonth}
                           options={upTo(12).map((month) => ({
                              value: month,
                              label: formatDate(new Date(2028, month - 1, 1), 'MMMM'),
                           }))}
                           onChange={(value) => change({ dueMonth: value })}
                           disabled={isPending}
                        />
                     )}
                     <Choice
                        id="recurring-task-day"
                        label={t('dueDay')}
                        value={details.dueDay ?? 1}
                        options={upTo(lastDueDay(frequency, dueMonth)).map((day) => ({
                           value: day,
                           label: String(day),
                        }))}
                        onChange={(value) => change({ dueDay: value })}
                        disabled={isPending}
                        hint={
                           (details.dueDay ?? 1) > SHORTEST_MONTH &&
                           (frequency === 'monthly' || dueMonth === 2)
                              ? t('shorterMonths')
                              : undefined
                        }
                     />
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
