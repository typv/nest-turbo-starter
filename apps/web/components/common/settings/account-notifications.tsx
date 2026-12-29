'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import {
   getNotificationPreferences,
   updateNotificationPreferences,
   type NotificationPreferences,
   type NotificationPreferencesPatch,
} from '@/lib/api/inbox';
import { SelectMenu, SettingsCard, SettingsRow, SettingsSection, SettingsShell } from './shared';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

type PreferenceKey = keyof NotificationPreferences['channels'];
type CategoryKey = keyof NotificationPreferences['categories'];

const channelRows: Array<{
   key: PreferenceKey;
   titleKey: MessageKey<'settings'>;
   descriptionKey: MessageKey<'settings'>;
}> = [
   {
      key: 'desktop',
      titleKey: 'desktop',
      descriptionKey: 'realTimeNotificationsInThis',
   },
   {
      key: 'mobile',
      titleKey: 'mobile',
      descriptionKey: 'realTimeNotificationsOnSupported',
   },
   { key: 'email', titleKey: 'email', descriptionKey: 'emailNotificationsOrScheduledDigests' },
   {
      key: 'slack',
      titleKey: 'slack',
      descriptionKey: 'notificationsDeliveredThroughAConnected',
   },
];

const categoryRows: Array<{
   key: CategoryKey;
   titleKey: MessageKey<'settings'>;
   descriptionKey: MessageKey<'settings'>;
}> = [
   {
      key: 'comments',
      titleKey: 'comments',
      descriptionKey: 'commentsAndActivityOnIssues',
   },
   { key: 'mentions', titleKey: 'mentions', descriptionKey: 'whenAnotherMemberMentionsYou' },
   {
      key: 'assignments',
      titleKey: 'assignments',
      descriptionKey: 'whenIssuesAreAssignedTo',
   },
   {
      key: 'statusChanges',
      titleKey: 'statusChanges',
      descriptionKey: 'importantIssueStatusAndBlocking',
   },
   {
      key: 'projectUpdates',
      titleKey: 'projectUpdates',
      descriptionKey: 'updatesPostedToProjectsYou',
   },
];

export default function AccountNotifications() {
   const t = useTranslations('settings');

   const [preferences, setPreferences] = useState<NotificationPreferences>();
   const [loading, setLoading] = useState(true);
   const [loadError, setLoadError] = useState<string>();
   const [saving, setSaving] = useState<string>();

   useEffect(() => {
      let active = true;
      getNotificationPreferences()
         .then((result) => {
            if (active) setPreferences(result);
         })
         .catch((error: unknown) => {
            if (active) {
               setLoadError(
                  error instanceof Error ? error.message : t('couldNotLoadNotificationPreferences')
               );
               toast.error(
                  error instanceof Error ? error.message : t('couldNotLoadNotificationPreferences')
               );
            }
         })
         .finally(() => {
            if (active) setLoading(false);
         });
      return () => {
         active = false;
      };
   }, [t]);

   const update = async (key: string, patch: NotificationPreferencesPatch) => {
      if (!preferences) return;
      const previous = preferences;
      setSaving(key);
      setPreferences({
         ...preferences,
         channels: {
            ...preferences.channels,
            ...(patch.desktop === undefined ? {} : { desktop: patch.desktop }),
            ...(patch.mobile === undefined ? {} : { mobile: patch.mobile }),
            ...(patch.email === undefined ? {} : { email: patch.email }),
            ...(patch.slack === undefined ? {} : { slack: patch.slack }),
         },
         categories: { ...preferences.categories, ...(patch.categories ?? {}) },
         emailFormat: patch.emailFormat ?? preferences.emailFormat,
      });
      try {
         setPreferences(await updateNotificationPreferences(patch));
      } catch (error: unknown) {
         setPreferences(previous);
         toast.error(
            error instanceof Error ? error.message : t('couldNotUpdateNotificationPreferences')
         );
      } finally {
         setSaving(undefined);
      }
   };

   return (
      <SettingsShell title={t('notifications')} description={t('chooseWhereAndWhenCircle')}>
         {loading ? (
            <div className="text-sm text-muted-foreground">
               {t('loadingNotificationPreferences')}
            </div>
         ) : !preferences ? (
            <div className="text-sm text-destructive">
               {loadError ?? t('notificationPreferencesAreUnavailable')}
            </div>
         ) : (
            <>
               <SettingsSection
                  title={t('channels')}
                  description={t('inAppInboxNotificationsRemain')}
               >
                  <SettingsCard>
                     {channelRows.map((row) => (
                        <SettingsRow
                           key={row.key}
                           title={t(row.titleKey)}
                           description={t(row.descriptionKey)}
                           trailing={
                              <Switch
                                 checked={preferences.channels[row.key]}
                                 disabled={saving === row.key}
                                 onCheckedChange={(checked) =>
                                    update(row.key, { [row.key]: checked })
                                 }
                              />
                           }
                        />
                     ))}
                     <SettingsRow
                        title={t('emailFormat')}
                        description={t('chooseImmediateDeliveryOrGrouped')}
                        trailing={
                           <SelectMenu
                              options={[
                                 { label: t('digest'), value: 'digest' },
                                 { label: t('immediate'), value: 'immediate' },
                              ]}
                              value={preferences.emailFormat}
                              onChange={(value) =>
                                 update('emailFormat', {
                                    emailFormat: value as 'digest' | 'immediate',
                                 })
                              }
                           />
                        }
                     />
                  </SettingsCard>
               </SettingsSection>
               <SettingsSection
                  title={t('notificationTypes')}
                  description={t('controlTheCategoriesUsedBy')}
               >
                  <SettingsCard>
                     {categoryRows.map((row) => (
                        <SettingsRow
                           key={row.key}
                           title={t(row.titleKey)}
                           description={t(row.descriptionKey)}
                           trailing={
                              <Switch
                                 checked={preferences.categories[row.key]}
                                 disabled={saving === row.key}
                                 onCheckedChange={(checked) =>
                                    update(row.key, { categories: { [row.key]: checked } })
                                 }
                              />
                           }
                        />
                     ))}
                  </SettingsCard>
               </SettingsSection>
            </>
         )}
      </SettingsShell>
   );
}
