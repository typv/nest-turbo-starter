'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { LarkAgentConfig } from './lark-agent-config/lark-agent-config';
import { SettingsCard, SettingsRow, SettingsSection, SettingsShell } from './shared';
import { TelegramUsernames } from './telegram-usernames';
import { larkKeys } from '@/hooks/queries/keys';
import { larkIntegrationService } from '@/services/lark-integration.service';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { useTranslations } from 'use-intl';

const LARK_DOMAINS = [
   { labelKey: 'larkGlobal', value: 'https://open.larksuite.com' },
   { labelKey: 'feishuChina', value: 'https://open.feishu.cn' },
] as const;

export default function Integrations() {
   const t = useTranslations('settings');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const queryClient = useQueryClient();
   const query = useQuery({
      queryKey: larkKeys.settings(orgId),
      queryFn: () => larkIntegrationService.get(orgId),
      enabled: Boolean(orgId),
   });
   const [appId, setAppId] = useState('');
   const [appSecret, setAppSecret] = useState('');
   const [domain, setDomain] = useState<string>(LARK_DOMAINS[0].value);
   const [groupChatId, setGroupChatId] = useState('');
   const [enabled, setEnabled] = useState(false);
   const [agentEnabled, setAgentEnabled] = useState(false);
   const [defaultTeamId, setDefaultTeamId] = useState('');
   const [openIds, setOpenIds] = useState<Record<string, string>>({});
   const [saveError, setSaveError] = useState('');
   const [saved, setSaved] = useState(false);

   useEffect(() => {
      const settings = query.data;
      if (!settings) return;
      setAppId(settings.appId);
      setDomain(settings.domain);
      setGroupChatId(settings.groupChatId);
      setEnabled(settings.enabled);
      setAgentEnabled(settings.agentEnabled ?? false);
      setDefaultTeamId(settings.defaultTeamId);
      setOpenIds(Object.fromEntries(settings.members.map((member) => [member.id, member.openId])));
   }, [query.data]);

   const mutation = useMutation({
      mutationFn: () =>
         larkIntegrationService.update(orgId, {
            appId: appId.trim(),
            ...(appSecret ? { appSecret } : {}),
            domain,
            groupChatId: groupChatId.trim(),
            enabled,
            agentEnabled,
            defaultTeamId,
            memberMappings: (query.data?.members ?? []).map((member) => ({
               memberId: member.id,
               openId: openIds[member.id]?.trim() ?? '',
            })),
         }),
      onSuccess: async () => {
         setAppSecret('');
         setSaveError('');
         setSaved(true);
         await queryClient.invalidateQueries({ queryKey: larkKeys.settings(orgId) });
      },
      onError: (error: Error) => {
         setSaved(false);
         setSaveError(error.message || t('couldNotSaveTheLark'));
      },
   });

   function handleSubmit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      setSaved(false);
      setSaveError('');
      mutation.mutate();
   }

   if (query.isLoading) {
      return (
         <SettingsShell title={t('integrations')} description={t('loadingWorkspaceConnections')}>
            <p className="text-sm text-muted-foreground">{t('loadingLarkSettings')}</p>
         </SettingsShell>
      );
   }

   if (query.isError || !query.data) {
      return (
         <SettingsShell
            title={t('integrations')}
            description={t('workspaceIntegrationsAreAvailableTo')}
         >
            <p className="text-sm text-destructive">
               {query.error instanceof Error
                  ? query.error.message
                  : t('couldNotLoadWorkspaceIntegration')}
            </p>
         </SettingsShell>
      );
   }

   return (
      <SettingsShell title={t('integrations')} description={t('connectALarkBotFor')}>
         <form onSubmit={handleSubmit} className="flex flex-col gap-8">
            <SettingsSection title={t('larkBot')} description={t('issueAssignmentsAreSentTo')}>
               <label className="flex items-center gap-2 text-sm">
                  <input
                     type="checkbox"
                     checked={enabled}
                     onChange={(event) => setEnabled(event.target.checked)}
                  />
                  {t('enableAssignmentNotifications')}
               </label>
               <label className="block text-sm font-medium">
                  {t('larkDomain')}
                  <select
                     value={domain}
                     onChange={(event) => setDomain(event.target.value)}
                     className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                     {LARK_DOMAINS.map((option) => (
                        <option key={option.value} value={option.value}>
                           {t(option.labelKey)}
                        </option>
                     ))}
                  </select>
               </label>
               <label className="block text-sm font-medium">
                  {t('appId')}
                  <Input
                     className="mt-1"
                     value={appId}
                     onChange={(event) => setAppId(event.target.value)}
                     autoComplete="off"
                  />
               </label>
               <label className="block text-sm font-medium">
                  {t('appSecret')}{' '}
                  {query.data.appSecretConfigured && (
                     <span className="font-normal text-muted-foreground">
                        {t('savedLeaveBlankToKeep')}
                     </span>
                  )}
                  <Input
                     className="mt-1"
                     type="password"
                     value={appSecret}
                     onChange={(event) => setAppSecret(event.target.value)}
                     autoComplete="new-password"
                     placeholder={query.data.appSecretConfigured ? '••••••••••••' : ''}
                  />
               </label>
               <label className="block text-sm font-medium">
                  {t('groupChatId')}
                  <Input
                     className="mt-1"
                     value={groupChatId}
                     onChange={(event) => setGroupChatId(event.target.value)}
                     autoComplete="off"
                  />
               </label>
               <SettingsCard>
                  <SettingsRow
                     title={t('larkAgent')}
                     description={t('larkAgentDescription')}
                     trailing={
                        <Switch
                           aria-label={t('larkAgent')}
                           checked={agentEnabled}
                           onCheckedChange={setAgentEnabled}
                        />
                     }
                  />
               </SettingsCard>
            </SettingsSection>

            <SettingsSection title={t('larkCommands')} description={t('larkCommandsDescription')}>
               <div>
                  <Label htmlFor="lark-default-team">{t('larkDefaultTeam')}</Label>
                  <Select value={defaultTeamId} onValueChange={setDefaultTeamId}>
                     <SelectTrigger id="lark-default-team" className="mt-1">
                        <SelectValue placeholder={t('larkDefaultTeamPlaceholder')} />
                     </SelectTrigger>
                     <SelectContent>
                        {query.data.teams.map((team) => (
                           <SelectItem key={team.id} value={team.id}>
                              {team.name}
                           </SelectItem>
                        ))}
                     </SelectContent>
                  </Select>
               </div>
            </SettingsSection>

            <SettingsSection
               title={t('memberMentions')}
               description={t('addEachCircleMembersLark')}
            >
               {query.data.members.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('noMembersAreAvailableIn')}</p>
               ) : (
                  <div className="rounded-lg border divide-y divide-border/60">
                     {query.data.members.map((member) => (
                        <label
                           key={member.id}
                           className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[1fr_1fr] sm:items-center"
                        >
                           <span className="min-w-0">
                              <span className="block font-medium">{member.name}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                 {member.email}
                              </span>
                           </span>
                           <Input
                              aria-label={t('larkOpenIdForName', { name: member.name })}
                              value={openIds[member.id] ?? ''}
                              onChange={(event) =>
                                 setOpenIds((current) => ({
                                    ...current,
                                    [member.id]: event.target.value,
                                 }))
                              }
                              placeholder={t('ou')}
                              autoComplete="off"
                           />
                        </label>
                     ))}
                  </div>
               )}
            </SettingsSection>

            <SettingsSection title={t('deliveryStatus')}>
               <p className="text-sm text-muted-foreground">
                  {t('pendingDeliveriesWaitingToSend', {
                     pendingDeliveries: query.data.pendingDeliveries,
                     needsConfiguration: query.data.needsConfiguration,
                     failedDeliveries: query.data.failedDeliveries,
                  })}
               </p>
            </SettingsSection>

            {saveError && (
               <p role="alert" className="text-sm text-destructive">
                  {saveError}
               </p>
            )}
            {saved && (
               <p role="status" className="text-sm text-emerald-600">
                  {t('larkWorkspaceSettingsSaved')}
               </p>
            )}
            <div>
               <Button type="submit" disabled={mutation.isPending}>
                  {mutation.isPending ? t('saving') : tCommon('saveSettings')}
               </Button>
            </div>
         </form>
         <LarkAgentConfig workspaceId={orgId} agentEnabled={query.data.agentEnabled ?? false} />
         <TelegramUsernames workspaceId={orgId} />
      </SettingsShell>
   );
}
