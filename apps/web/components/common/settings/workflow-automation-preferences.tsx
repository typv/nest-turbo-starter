'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import QueryErrorState from '@/components/common/query-error-state';
import {
   getMemberPreferences,
   updateMemberPreferences,
   type MemberPreferences,
} from '@/lib/api/member-preferences';
import { SettingsCard, SettingsRow } from './shared';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

const QUERY_KEY = ['member-preferences'] as const;

const ROWS: {
   key: keyof MemberPreferences;
   titleKey: MessageKey<'settings'>;
   descriptionKey: MessageKey<'settings'>;
}[] = [
   {
      key: 'autoAssignOnCreate',
      titleKey: 'autoAssignToSelf',
      descriptionKey: 'whenCreatingNewIssuesAlways',
   },
   {
      key: 'autoAssignOnStart',
      titleKey: 'onMoveToStartedStatus',
      descriptionKey: 'whenYouMoveAnUnassigned',
   },
];

/** Persisted auto-assign switches; the server applies them on issue create and status change. */
export function WorkflowAutomationPreferences() {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('settings');

   const queryClient = useQueryClient();
   const query = useQuery({ queryKey: QUERY_KEY, queryFn: getMemberPreferences });
   const mutation = useMutation({
      mutationFn: updateMemberPreferences,
      onSuccess: (preferences) => queryClient.setQueryData(QUERY_KEY, preferences),
      onError: (error) =>
         toast.error(error instanceof Error ? error.message : t('couldNotSaveThePreference')),
   });

   if (query.isError) {
      return (
         <QueryErrorState
            subject={tCatalog('subject.automationPreferences')}
            error={query.error}
            onRetry={() => void query.refetch()}
         />
      );
   }

   return (
      <SettingsCard>
         {ROWS.map((row) => (
            <SettingsRow
               key={row.key}
               title={t(row.titleKey)}
               description={t(row.descriptionKey)}
               trailing={
                  <Switch
                     aria-label={t(row.titleKey)}
                     checked={query.data?.[row.key] ?? false}
                     disabled={query.isPending || mutation.isPending}
                     onCheckedChange={(checked) => mutation.mutate({ [row.key]: checked })}
                  />
               }
            />
         ))}
      </SettingsCard>
   );
}
