'use client';

import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { useTranslations } from 'use-intl';
import { IntegrationsLink } from '@/components/common/targets/integrations-link';
import { ChoiceList } from '@/components/common/targets/choice-list';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { ROUTES } from '@/constants/routes';
import { useMonitorAlerts, useSaveMonitorAlerts } from '@/hooks/queries/use-monitors-query';
import { useReturnFocus } from '@/hooks/use-return-focus';
import type { Monitor, MonitorAlerts } from '@/services/monitors.service';
import { AlertGroups } from './alert-groups';

interface MonitorAlertsDialogProps {
   projectId: string;
   /** Empty when the page is about this project only. */
   projectName: string;
   /** Without one, the settings are those of the project. */
   monitor?: Monitor;
   onClose: () => void;
}

/** Whom the bot tags when a server goes down: for a whole project, or for one server. */
export function MonitorAlertsDialog({
   projectId,
   projectName,
   monitor,
   onClose,
}: MonitorAlertsDialogProps) {
   const t = useTranslations('uptime');
   const returnFocus = useReturnFocus();
   const { data, error, isFetchedAfterMount, refetch } = useMonitorAlerts(projectId, monitor?.id);

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent
            className="max-h-[90svh] overflow-y-auto sm:max-w-md"
            onCloseAutoFocus={returnFocus}
         >
            <DialogHeader>
               <DialogTitle className="break-words">
                  {monitor ? t('serverAlertsTitle', { name: monitor.name }) : t('alertsTitle')}
               </DialogTitle>
               <DialogDescription>
                  {monitor
                     ? t('serverAlertsDescription')
                     : t('alertsDescription', { project: projectName || 'none' })}
               </DialogDescription>
            </DialogHeader>
            {/* The fields start from the saved values, so not from ones seen earlier. */}
            {data && isFetchedAfterMount ? (
               data.groups.lark + data.groups.telegram > 0 ? (
                  <AlertsForm
                     projectId={projectId}
                     monitorId={monitor?.id}
                     alerts={data}
                     onClose={onClose}
                  />
               ) : (
                  <GroupNeeded projectId={projectId} canManage={data.canManage} onClose={onClose} />
               )
            ) : error ? (
               <QueryErrorState
                  subject={t('alertsSubject')}
                  error={error}
                  onRetry={() => void refetch()}
               />
            ) : (
               <Skeleton className="h-56" role="status" aria-label={t('loadingAlerts')} />
            )}
         </DialogContent>
      </Dialog>
   );
}

/** Without a group nothing is sent, so there is nobody to tag yet. */
function GroupNeeded({
   projectId,
   canManage,
   onClose,
}: {
   projectId: string;
   canManage: boolean;
   onClose: () => void;
}) {
   const t = useTranslations('uptime');
   const { orgId } = useParams<{ orgId: string }>();

   return (
      <>
         <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            {t('noAlertGroups')} {canManage && t('connectAGroupFirst')}
         </p>
         <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
               {t('close')}
            </Button>
            {canManage && (
               <Button asChild>
                  <Link href={ROUTES.WORKSPACE.PROJECT_SETTINGS(orgId, projectId)}>
                     {t('connectAGroup')}
                  </Link>
               </Button>
            )}
         </DialogFooter>
      </>
   );
}

function AlertsForm({
   projectId,
   monitorId,
   alerts,
   onClose,
}: {
   projectId: string;
   monitorId?: string;
   alerts: MonitorAlerts;
   onClose: () => void;
}) {
   const t = useTranslations('uptime');
   const tCommon = useTranslations('common');
   const { orgId } = useParams<{ orgId: string }>();
   const save = useSaveMonitorAlerts(projectId, monitorId);
   const [isOwn, setIsOwn] = useState(alerts.isOwn ?? true);
   const [chosenIds, setChosenIds] = useState(alerts.mentionMemberIds);
   const [mentionAll, setMentionAll] = useState(alerts.mentionAll);
   const { canManage, groups, people } = alerts;
   const isLocked = !canManage || save.isPending;

   const noteOf = ({ hasLark, hasTelegram }: MonitorAlerts['people'][number]) => {
      const lacksLark = groups.lark > 0 && !hasLark;
      const lacksTelegram = groups.telegram > 0 && !hasTelegram;
      if (lacksLark && lacksTelegram) return t('noAccounts');
      if (lacksLark) return t('noLarkAccount');
      return lacksTelegram ? t('noTelegramAccount') : undefined;
   };
   const lacksAccount = people.some((person) => chosenIds.includes(person.id) && noteOf(person));

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      save.mutate(isOwn ? { mentionMemberIds: chosenIds, mentionAll } : null, {
         onSuccess: onClose,
      });
   };

   return (
      <form onSubmit={handleSubmit} className="min-w-0 space-y-5">
         <AlertGroups projectId={projectId} groups={groups} />
         {monitorId && (
            <div className="space-y-1.5">
               <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="alerts-own">{t('ownAlerts')}</Label>
                  <Switch
                     id="alerts-own"
                     aria-describedby="alerts-own-hint"
                     checked={isOwn}
                     onCheckedChange={setIsOwn}
                     disabled={isLocked}
                  />
               </div>
               <p id="alerts-own-hint" className="text-xs text-muted-foreground">
                  {t(isOwn ? 'ownAlertsHint' : 'projectAlertsHint')}
               </p>
            </div>
         )}
         {isOwn && (
            <>
               <ChoiceList
                  legend={t('peopleToTag')}
                  choices={people.map((person) => ({
                     id: person.id,
                     label: person.name,
                     note: noteOf(person),
                  }))}
                  chosenIds={chosenIds}
                  onChange={setChosenIds}
                  disabled={isLocked}
               >
                  {people.length === 0 && (
                     <p className="text-sm text-muted-foreground">{t('nobodyToTag')}</p>
                  )}
                  <p className="text-xs text-muted-foreground">{t('peopleToTagHint')}</p>
                  {canManage && lacksAccount && (
                     <IntegrationsLink workspaceId={orgId} newTab>
                        {t('addAccounts')}
                     </IntegrationsLink>
                  )}
               </ChoiceList>
               <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                     <Label htmlFor="alerts-everyone">{t('tagEveryone')}</Label>
                     <Switch
                        id="alerts-everyone"
                        aria-describedby="alerts-everyone-hint"
                        checked={mentionAll}
                        onCheckedChange={setMentionAll}
                        disabled={isLocked}
                     />
                  </div>
                  <p id="alerts-everyone-hint" className="text-xs text-muted-foreground">
                     {t('tagEveryoneHint')}
                  </p>
               </div>
            </>
         )}
         <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
               {canManage ? tCommon('cancel') : t('close')}
            </Button>
            {canManage && (
               <Button type="submit" disabled={save.isPending}>
                  {save.isPending && <Loader2 className="size-3.5 animate-spin" />}
                  {tCommon('save')}
               </Button>
            )}
         </DialogFooter>
      </form>
   );
}
