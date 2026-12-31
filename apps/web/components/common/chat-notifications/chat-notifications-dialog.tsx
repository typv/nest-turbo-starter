'use client';

import { type FormEvent, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'use-intl';
import QueryErrorState from '@/components/common/query-error-state';
import { ChoiceList } from '@/components/common/targets/choice-list';
import { GroupsNotLoaded } from '@/components/common/targets/groups-not-loaded';
import { IntegrationsLink } from '@/components/common/targets/integrations-link';
import { ReminderTimesField } from '@/components/common/targets/reminder-times-field';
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
import { useLarkMembers, useTargetGroups } from '@/hooks/queries/use-target-notifications-query';
import { useReturnFocus } from '@/hooks/use-return-focus';
import { NO_NOTIFICATIONS, type TargetGroup, toNotificationsInput } from '@/lib/target-reminders';
import type { TargetNotifications } from '@/services/targets.service';

interface ChoiceFieldProps {
   chosenIds: string[];
   onChange: (chosenIds: string[]) => void;
   disabled: boolean;
}

/** What the messages are about differs between features; the rest of the wording is shared. */
export interface ChatNotificationsTexts {
   description: string;
   noGroupChosen: string;
   reminders: string;
   remindersHint: string;
   /** Set when reminders are the only messages, so turning them off silences the groups. */
   remindersOff?: string;
}

interface GroupsFieldProps extends ChoiceFieldProps {
   noGroupChosen: string;
   groups: TargetGroup[];
   isLarkEnabled: boolean;
}

function GroupsField({
   groups,
   isLarkEnabled,
   noGroupChosen,
   chosenIds,
   onChange,
   disabled,
}: GroupsFieldProps) {
   const t = useTranslations('targets');
   const tProjects = useTranslations('projects');

   const noteOf = ({ channel, status }: TargetGroup) => {
      if (channel === 'lark' && !isLarkEnabled) return t('larkBotOff');
      if (status === 'needs_config') return tProjects('needsAttention');
      return status === 'disabled' ? tProjects('paused') : undefined;
   };
   const renderChannel = (channel: TargetGroup['channel'], legend: string, unnamed: string) => {
      const ofChannel = groups.filter((group) => group.channel === channel);
      return (
         ofChannel.length > 0 && (
            <ChoiceList
               legend={legend}
               choices={ofChannel.map((group) => ({
                  id: group.id,
                  label: group.chatTitle || unnamed,
                  note: noteOf(group),
               }))}
               chosenIds={chosenIds}
               onChange={onChange}
               disabled={disabled}
            />
         )
      );
   };
   const isNoneChosen = !groups.some(({ id }) => chosenIds.includes(id));

   return (
      <div className="space-y-3">
         {renderChannel('lark', t('larkGroups'), tProjects('larkGroup'))}
         {renderChannel('telegram', t('telegramGroups'), tProjects('telegramGroup'))}
         <p aria-live="polite" className="text-xs text-muted-foreground empty:hidden">
            {isNoneChosen && noGroupChosen}
         </p>
      </div>
   );
}

function MentionsField({
   workspaceId,
   chosenIds,
   onChange,
   disabled,
}: ChoiceFieldProps & { workspaceId: string }) {
   const t = useTranslations('targets');
   const { data: members, error, isPending, refetch } = useLarkMembers(workspaceId);

   return (
      <ChoiceList
         legend={t('peopleToMention')}
         choices={(members ?? []).map(({ id, name, email, openId }) => ({
            id,
            label: name || email,
            note: openId ? undefined : t('noOpenId'),
            isLocked: !openId,
         }))}
         chosenIds={chosenIds}
         onChange={onChange}
         disabled={disabled}
      >
         {isPending && (
            <div role="status" aria-busy="true" aria-label={t('loadingMembers')}>
               <Skeleton className="h-16" />
            </div>
         )}
         {error && !members && (
            <QueryErrorState
               compact
               subject={t('membersSubject')}
               error={error}
               onRetry={() => void refetch()}
            />
         )}
         <p className="text-xs text-muted-foreground">{t('mentionHint')}</p>
         {members?.some(({ openId }) => !openId) && (
            <IntegrationsLink workspaceId={workspaceId} newTab>
               {t('addOpenIds')}
            </IntegrationsLink>
         )}
      </ChoiceList>
   );
}

interface ChatNotificationsDialogProps {
   workspaceId: string;
   /** Of what the notifications are about. */
   name: string;
   texts: ChatNotificationsTexts;
   saved: TargetNotifications;
   isSaving: boolean;
   onSave: (notifications: TargetNotifications, onSaved: () => void) => void;
   onConnectGroup: () => void;
   onClose: () => void;
}

/** Mounted only while open, so its fields always start from the saved values. */
export function ChatNotificationsDialog({
   workspaceId,
   name,
   texts,
   saved,
   isSaving,
   onSave,
   onConnectGroup,
   onClose,
}: ChatNotificationsDialogProps) {
   const t = useTranslations('targets');
   const tCommon = useTranslations('common');
   const tProjects = useTranslations('projects');
   const returnFocus = useReturnFocus();
   const { groups, isLarkEnabled, isReady, isError, retry } = useTargetGroups(workspaceId);

   const [draft, setDraft] = useState<TargetNotifications>({
      ...saved,
      times: saved.times.length > 0 ? saved.times : NO_NOTIFICATIONS.times,
   });
   const change = (changes: Partial<TargetNotifications>) => setDraft({ ...draft, ...changes });

   // The draft keeps people who are hidden for now, in case they are shown again.
   const input = toNotificationsInput(draft, groups);
   const hasLarkGroup = groups.some(
      ({ id, channel }) => channel === 'lark' && draft.groupIds.includes(id)
   );
   const needsGroup = isReady && groups.length === 0;
   // Reminders without a group reach nobody. Unknown groups may well be chosen.
   const canRemind = !isReady || input.groupIds.length > 0;
   const canSubmit = isReady && !isSaving && (!input.remindersEnabled || input.times.length > 0);

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (canSubmit) onSave(input, onClose);
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent
            className="max-h-[90svh] overflow-y-auto sm:max-w-md"
            onCloseAutoFocus={returnFocus}
         >
            <form onSubmit={handleSubmit} className="min-w-0 space-y-5">
               <DialogHeader className="min-w-0">
                  <DialogTitle className="pr-6 break-words">
                     {t('notificationsFor', { name })}
                  </DialogTitle>
                  <DialogDescription>{texts.description}</DialogDescription>
               </DialogHeader>
               {needsGroup ? (
                  <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                     {t('noGroupsToChoose')}
                  </p>
               ) : isReady ? (
                  <GroupsField
                     groups={groups}
                     isLarkEnabled={isLarkEnabled}
                     noGroupChosen={texts.noGroupChosen}
                     chosenIds={draft.groupIds}
                     onChange={(groupIds) => change({ groupIds })}
                     disabled={isSaving}
                  />
               ) : (
                  <GroupsNotLoaded isError={isError} onRetry={retry} />
               )}
               {canRemind && (
                  <div className="space-y-1 border-t pt-4">
                     <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="chat-reminders-enabled">{texts.reminders}</Label>
                        <Switch
                           id="chat-reminders-enabled"
                           aria-describedby="chat-reminders-hint"
                           checked={draft.remindersEnabled}
                           onCheckedChange={(remindersEnabled) => change({ remindersEnabled })}
                           disabled={isSaving}
                        />
                     </div>
                     <p id="chat-reminders-hint" className="text-xs text-muted-foreground">
                        {(!draft.remindersEnabled && texts.remindersOff) || texts.remindersHint}
                     </p>
                  </div>
               )}
               {canRemind && draft.remindersEnabled && (
                  <ReminderTimesField
                     times={draft.times}
                     onChange={(times) => change({ times })}
                     disabled={isSaving}
                  />
               )}
               {draft.remindersEnabled && hasLarkGroup && (
                  <MentionsField
                     workspaceId={workspaceId}
                     chosenIds={draft.mentionMemberIds}
                     onChange={(mentionMemberIds) => change({ mentionMemberIds })}
                     disabled={isSaving}
                  />
               )}
               <DialogFooter>
                  <Button type="button" variant="ghost" onClick={onClose}>
                     {tCommon('cancel')}
                  </Button>
                  {needsGroup ? (
                     <Button type="button" onClick={onConnectGroup}>
                        {tProjects('connectGroup')}
                     </Button>
                  ) : (
                     <Button type="submit" disabled={!canSubmit}>
                        {isSaving && <Loader2 className="size-3.5 animate-spin" />}
                        {tCommon('save')}
                     </Button>
                  )}
               </DialogFooter>
            </form>
         </DialogContent>
      </Dialog>
   );
}
