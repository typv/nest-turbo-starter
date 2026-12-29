'use client';

import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { describeTelegramError } from '@/lib/integration-event-labels';
import {
   projectTelegramIntegrationKey,
   projectTelegramIntegrationService,
   TelegramSubscription,
   UpdateTelegramSubscriptionPayload,
} from '@/services/project-telegram-integration.service';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ProjectTelegramEventFilter } from './project-telegram-event-filter';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

const STATUS_LABELS: Record<TelegramSubscription['status'], MessageKey<'projects'>> = {
   active: 'active',
   needs_config: 'needsAttention',
   disabled: 'paused',
};

interface ProjectTelegramSubscriptionRowProps {
   projectId: string;
   subscription: TelegramSubscription;
   eventTypes: string[];
   canManage: boolean;
}

export function ProjectTelegramSubscriptionRow({
   projectId,
   subscription,
   eventTypes,
   canManage,
}: ProjectTelegramSubscriptionRowProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const queryClient = useQueryClient();
   const [expanded, setExpanded] = useState(false);
   const [confirmRemove, setConfirmRemove] = useState(false);
   const invalidate = () =>
      queryClient.invalidateQueries({ queryKey: projectTelegramIntegrationKey(projectId) });

   const update = useMutation({
      mutationFn: (payload: UpdateTelegramSubscriptionPayload) =>
         projectTelegramIntegrationService.update(projectId, subscription.id, payload),
      onSuccess: invalidate,
      onError: (error: Error) => toast.error(error.message || t('couldNotUpdateTheGroup')),
   });
   const remove = useMutation({
      mutationFn: () => projectTelegramIntegrationService.remove(projectId, subscription.id),
      onSuccess: async () => {
         setConfirmRemove(false);
         await invalidate();
      },
      onError: (error: Error) => toast.error(error.message || t('couldNotRemoveTheGroup')),
   });

   const title = subscription.chatTitle || t('telegramGroup');
   const problem =
      subscription.status === 'needs_config'
         ? describeTelegramError(subscription.lastErrorCode, tCatalog)
         : null;
   const busy = update.isPending || remove.isPending;

   return (
      <li className="flex flex-col gap-3 px-4 py-3">
         <div className="flex flex-wrap items-center gap-3">
            <Button
               type="button"
               variant="ghost"
               size="icon"
               className="size-6"
               onClick={() => setExpanded((value) => !value)}
               aria-expanded={expanded}
               aria-label={expanded ? t('hideEventsFor', { title }) : t('showEventsFor', { title })}
            >
               {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
            </Button>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{title}</span>
            <Badge variant={subscription.status === 'needs_config' ? 'destructive' : 'secondary'}>
               {t(STATUS_LABELS[subscription.status])}
            </Badge>
            {canManage && subscription.status === 'needs_config' ? (
               <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => update.mutate({ status: 'active' })}
               >
                  {t('reEnable')}
               </Button>
            ) : (
               <Switch
                  checked={subscription.status === 'active'}
                  disabled={!canManage || busy}
                  onCheckedChange={(checked) =>
                     update.mutate({ status: checked ? 'active' : 'disabled' })
                  }
                  aria-label={t('sendNotificationsToTitle', { title })}
               />
            )}
            {canManage && (
               <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 text-muted-foreground"
                  disabled={busy}
                  onClick={() => setConfirmRemove(true)}
                  aria-label={t('removeTitle', { title })}
               >
                  <Trash2 className="size-4" />
               </Button>
            )}
         </div>
         {problem && <p className="text-xs text-destructive pl-9">{problem}</p>}
         {expanded && (
            <div className="pl-9">
               <ProjectTelegramEventFilter
                  idPrefix={subscription.id}
                  value={subscription.eventFilter}
                  available={eventTypes}
                  disabled={!canManage || busy}
                  onChange={(eventFilter) => update.mutate({ eventFilter })}
               />
            </div>
         )}

         <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>{t('disconnectTitle', { title })}</AlertDialogTitle>
                  <AlertDialogDescription>
                     {t('theGroupStopsReceivingProject')}
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={() => remove.mutate()} disabled={remove.isPending}>
                     {t('disconnect')}
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
      </li>
   );
}
