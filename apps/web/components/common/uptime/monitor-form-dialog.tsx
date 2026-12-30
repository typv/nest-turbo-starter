'use client';

import { ProjectCombobox } from '@/components/common/costs/project-combobox';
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
import { useCreateMonitor, useUpdateMonitor } from '@/hooks/queries/use-monitors-query';
import { useReturnFocus } from '@/hooks/use-return-focus';
import { isBlockedAddress, isWebAddress } from '@/lib/monitor-status';
import type { Monitor } from '@/services/monitors.service';
import { Loader2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslations } from 'use-intl';

interface MonitorFormDialogProps {
   /** Project of the server; undefined until one of `projects` is chosen. */
   projectId?: string;
   /** Lets the user choose the project. */
   projects?: { id: string; name: string }[];
   /** Edits this server instead of adding one. */
   monitor?: Monitor;
   onClose: () => void;
}

/** Mounted only while open, so its fields always start from the saved values. */
export function MonitorFormDialog({
   projectId: initialProjectId,
   projects,
   monitor,
   onClose,
}: MonitorFormDialogProps) {
   const t = useTranslations('uptime');
   const tCommon = useTranslations('common');
   const returnFocus = useReturnFocus();
   const [projectId, setProjectId] = useState(initialProjectId ?? '');
   const create = useCreateMonitor();
   const update = useUpdateMonitor(projectId);
   const isPending = create.isPending || update.isPending;

   const [name, setName] = useState(monitor?.name ?? '');
   const [url, setUrl] = useState(monitor?.url ?? '');
   const [problem, setProblem] = useState<string | null>(null);
   const canSubmit = Boolean(projectId && name.trim() && url.trim() && !isPending);

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (!canSubmit) return;
      const details = { name: name.trim(), url: url.trim() };
      if (!isWebAddress(details.url)) {
         setProblem(t('addressInvalid'));
         return;
      }
      const options = {
         onSuccess: onClose,
         onError: (error: Error) => {
            if (isBlockedAddress(error)) setProblem(t('addressBlocked'));
         },
      };
      if (monitor) update.mutate({ id: monitor.id, ...details }, options);
      else create.mutate({ projectId, ...details }, options);
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent
            className="max-h-[90svh] overflow-y-auto sm:max-w-md"
            onCloseAutoFocus={returnFocus}
         >
            <form onSubmit={handleSubmit} className="min-w-0 space-y-4" noValidate>
               <DialogHeader>
                  <DialogTitle>{monitor ? t('editServer') : t('addServer')}</DialogTitle>
                  <DialogDescription>{t('serversDescription')}</DialogDescription>
               </DialogHeader>
               {projects && (
                  <div className="space-y-2">
                     <Label htmlFor="monitor-project">{t('project')}</Label>
                     <ProjectCombobox
                        id="monitor-project"
                        value={projectId}
                        options={projects.map(({ id, name }) => ({ value: id, label: name }))}
                        placeholder={t('chooseProject')}
                        className="w-full"
                        disabled={isPending}
                        onChange={setProjectId}
                     />
                  </div>
               )}
               <div className="space-y-2">
                  <Label htmlFor="monitor-name">{t('name')}</Label>
                  <Input
                     id="monitor-name"
                     value={name}
                     onChange={(event) => setName(event.target.value)}
                     placeholder={t('namePlaceholder')}
                     maxLength={80}
                     disabled={isPending}
                  />
               </div>
               <div className="space-y-2">
                  <Label htmlFor="monitor-url">{t('address')}</Label>
                  <Input
                     id="monitor-url"
                     type="url"
                     value={url}
                     onChange={(event) => {
                        setUrl(event.target.value);
                        setProblem(null);
                     }}
                     placeholder={t('addressPlaceholder')}
                     maxLength={2048}
                     autoComplete="off"
                     spellCheck={false}
                     disabled={isPending}
                     aria-invalid={problem !== null}
                     aria-describedby="monitor-url-hint"
                  />
                  <p
                     id="monitor-url-hint"
                     role={problem ? 'alert' : undefined}
                     className={
                        problem
                           ? 'text-xs text-destructive-foreground'
                           : 'text-xs text-muted-foreground'
                     }
                  >
                     {problem ?? t('addressHint')}
                  </p>
               </div>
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
