'use client';

import { CustomizeSidebarDialog } from '@/components/layout/sidebar/customize-sidebar-dialog';
import { Button } from '@/components/ui/button';
import { useWorkspaces } from '@/hooks/queries';
import { getActiveWorkspace, saveActiveWorkspace } from '@/lib/utils/workspace-persistence';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsCard, SettingsRow, SettingsSection, SettingsShell, SelectMenu } from './shared';
import { ThemePreferences } from './theme-preferences';
import { WorkflowAutomationPreferences } from './workflow-automation-preferences';
import { useTranslations } from 'use-intl';
import { LanguageSelect } from '@/components/layout/language-select';

function UnavailablePreferences() {
   const t = useTranslations('settings');

   return (
      <div className="rounded-lg border border-dashed border-border/70 p-5">
         <p className="text-sm font-medium">{t('additionalPersonalPreferencesAreUnavailable')}</p>
         <p className="mt-1 text-xs text-muted-foreground">{t('homeViewDisplayNameEditor')}</p>
      </div>
   );
}

/** Personal settings backed by real client behavior; unsupported preferences stay explicit. */
export default function Preferences() {
   const t = useTranslations('settings');
   const tCommon = useTranslations('common');

   const [customizeOpen, setCustomizeOpen] = useState(false);
   const { data: workspaces, isLoading: workspacesLoading } = useWorkspaces();
   const [defaultWorkspaceSlug, setDefaultWorkspaceSlug] = useState('');

   useEffect(() => {
      const saved = getActiveWorkspace();
      if (saved) setDefaultWorkspaceSlug(saved);
      else if (workspaces && workspaces.length > 0) setDefaultWorkspaceSlug(workspaces[0].slug);
   }, [workspaces]);

   const handleDefaultWorkspaceChange = (slug: string) => {
      setDefaultWorkspaceSlug(slug);
      saveActiveWorkspace(slug);
      const wsName = workspaces?.find((workspace) => workspace.slug === slug)?.name || slug;
      toast.success(t('defaultWorkspaceSetToWs', { wsName }));
   };

   return (
      <SettingsShell title={t('preferences')}>
         <SettingsSection title={t('general')}>
            <SettingsCard>
               <SettingsRow
                  title={t('defaultWorkspace')}
                  description={t('selectWhichWorkspaceToOpen')}
                  trailing={
                     workspacesLoading ? (
                        <span className="text-xs text-muted-foreground">{tCommon('loading')}</span>
                     ) : workspaces && workspaces.length > 0 ? (
                        <SelectMenu
                           value={defaultWorkspaceSlug || workspaces[0]?.slug}
                           options={workspaces.map((workspace) => ({
                              label: workspace.name,
                              value: workspace.slug,
                           }))}
                           onChange={handleDefaultWorkspaceChange}
                        />
                     ) : (
                        <span className="text-xs text-muted-foreground">{t('noWorkspaces')}</span>
                     )
                  }
               />
               <SettingsRow
                  title={tCommon('language')}
                  description={t('chooseLanguage')}
                  trailing={<LanguageSelect />}
               />
            </SettingsCard>
         </SettingsSection>

         <SettingsSection title={t('interfaceAndTheme')}>
            <SettingsCard>
               <SettingsRow
                  title={t('appSidebar')}
                  description={t('customizeSidebarItemVisibilityOrdering')}
                  trailing={
                     <Button size="xs" variant="ghost" onClick={() => setCustomizeOpen(true)}>
                        {t('customize')}
                     </Button>
                  }
               />
            </SettingsCard>
            <ThemePreferences />
         </SettingsSection>

         <SettingsSection title={t('automationsAndWorkflows')}>
            <WorkflowAutomationPreferences />
         </SettingsSection>

         <SettingsSection title={t('otherPreferences')}>
            <UnavailablePreferences />
         </SettingsSection>

         <CustomizeSidebarDialog open={customizeOpen} onOpenChange={setCustomizeOpen} />
      </SettingsShell>
   );
}
