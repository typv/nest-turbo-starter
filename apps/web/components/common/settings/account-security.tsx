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
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { useApiKeys, useRevokeApiKey } from '@/hooks/queries';
import type { ApiKey } from '@/services/api-keys.service';
import { parseISO } from 'date-fns';
import { KeyRound, Plus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { CopyField } from './copy-field';
import { CreateApiKeyDialog, MCP_URL } from './create-api-key-dialog';
import { SettingsCard, SettingsRow, SettingsSection, SettingsShell } from './shared';
import { useTranslations } from 'use-intl';
import { useFormatters } from '@/i18n/use-formatters';

function ApiKeyList({ onRevoke }: { onRevoke: (key: ApiKey) => void }) {
   const t = useTranslations('settings');
   const tCommon = useTranslations('common');

   const formatters = useFormatters();
   const formatDate = (value: string) => formatters.formatDate(parseISO(value), 'MMM d, yyyy');

   const { data: keys, isError, refetch } = useApiKeys();

   if (isError) {
      return (
         <SettingsRow
            title={t('couldNotLoadApiKeys')}
            trailing={
               <Button size="xs" variant="outline" onClick={() => void refetch()}>
                  {tCommon('retry')}
               </Button>
            }
         />
      );
   }
   if (!keys) return <SettingsRow title={t('loadingApiKeys')} muted />;
   if (keys.length === 0) {
      return <SettingsRow title={t('noApiKeys')} description={t('createAKeyToConnect')} />;
   }
   return keys.map((key) => (
      <SettingsRow
         key={key.id}
         icon={<KeyRound className="size-4" />}
         title={<span className="truncate">{key.name}</span>}
         description={
            <>
               <span className="font-mono">{key.keyPrefix}…</span> ·{' '}
               {t('createdOn', { date: formatDate(key.createdAt) })} ·{' '}
               {key.lastUsedAt
                  ? t('lastUsedLastUsedAt', { lastUsedAt: formatDate(key.lastUsedAt) })
                  : t('neverUsed')}
            </>
         }
         trailing={
            <Button
               size="xs"
               variant="ghost"
               className="hover:text-destructive"
               aria-label={t('revokeName', { name: key.name })}
               onClick={() => onRevoke(key)}
            >
               {t('revoke')}
            </Button>
         }
      />
   ));
}

export default function AccountSecurity() {
   const t = useTranslations('settings');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const [creating, setCreating] = useState(false);
   const [keyToRevoke, setKeyToRevoke] = useState<ApiKey | null>(null);
   const revokeKey = useRevokeApiKey();

   return (
      <SettingsShell title={t('securityAccess')}>
         <SettingsSection
            title={t('personalApiKeys')}
            description={t('letAiClientsSuchAs')}
            action={
               <Button size="xs" onClick={() => setCreating(true)}>
                  <Plus className="size-3.5" />
                  {t('createKey')}
               </Button>
            }
         >
            <SettingsCard>
               <ApiKeyList onRevoke={setKeyToRevoke} />
            </SettingsCard>
         </SettingsSection>

         <SettingsSection
            title={t('mcpServer')}
            description={t('addThisUrlToYour')}
            action={
               <Button size="xs" variant="outline" asChild>
                  <Link href={ROUTES.WORKSPACE.SETTINGS_MCP(orgId)}>{t('setupGuide')}</Link>
               </Button>
            }
         >
            <CopyField label={t('serverUrl')} value={MCP_URL} />
         </SettingsSection>

         {creating && <CreateApiKeyDialog onClose={() => setCreating(false)} />}

         <AlertDialog
            open={Boolean(keyToRevoke)}
            onOpenChange={(open) => !open && setKeyToRevoke(null)}
         >
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>
                     {t('revokeName2', { name: keyToRevoke?.name ?? '' })}
                  </AlertDialogTitle>
                  <AlertDialogDescription>{t('appsUsingThisKeyLose')}</AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                     onClick={() => keyToRevoke && revokeKey.mutate(keyToRevoke.id)}
                  >
                     {t('revokeKey')}
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
      </SettingsShell>
   );
}
