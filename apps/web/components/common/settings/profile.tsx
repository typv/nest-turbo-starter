'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/store/auth-store';
import { useUpdateMember } from '@/hooks/queries/use-members-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsCard, SettingsRow, SettingsSection, SettingsShell } from './shared';
import { useTranslations } from 'use-intl';

/** Personal "Profile" settings. */
export default function Profile() {
   const t = useTranslations('settings');
   const tCommon = useTranslations('common');

   const authUser = useAuthStore((s) => s.user);
   const setUser = useAuthStore((s) => s.setUser);
   const updateMember = useUpdateMember();
   const me = authUser;
   const [name, setName] = useState(me?.name || '');

   useEffect(() => {
      setName(me?.name || '');
   }, [me?.name]);

   if (!me) {
      return (
         <SettingsShell title={t('profile')}>
            <SettingsSection>
               <SettingsCard>
                  <p className="p-4 text-sm text-muted-foreground">
                     {t('yourProfileIsUnavailableUntil')}
                  </p>
               </SettingsCard>
            </SettingsSection>
         </SettingsShell>
      );
   }

   const handleSaveName = () => {
      const trimmed = name.trim();
      if (!trimmed || trimmed === me.name) {
         setName(me.name || '');
         return;
      }
      updateMember.mutate(
         { id: me.id, payload: { name: trimmed } },
         {
            onSuccess: () => {
               setUser({ ...me, name: trimmed });
               toast.success(t('nameUpdated'));
            },
         }
      );
   };

   return (
      <SettingsShell title={t('profile')}>
         <SettingsSection>
            <SettingsCard>
               <SettingsRow
                  title={t('profilePicture')}
                  trailing={
                     <Avatar className="size-9">
                        <AvatarImage src={me.avatarUrl} alt={me.name} />
                        <AvatarFallback>{me.name ? me.name[0] : 'U'}</AvatarFallback>
                     </Avatar>
                  }
               />
               <SettingsRow
                  title={tCommon('email')}
                  description={t('emailChangesAreNotConfigured')}
                  trailing={<span className="text-foreground">{me.email}</span>}
               />
               <SettingsRow
                  title={t('fullName')}
                  trailing={
                     <Input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        onBlur={handleSaveName}
                        onKeyDown={(e) => {
                           if (e.key === 'Enter') e.currentTarget.blur();
                        }}
                        disabled={updateMember.isPending}
                        className="h-8 w-44"
                     />
                  }
               />
               <SettingsRow
                  title={tCommon('title')}
                  description={t('jobTitlePersistenceIsNot')}
                  trailing={
                     <span className="text-xs text-muted-foreground">{tCommon('unavailable')}</span>
                  }
               />
               <SettingsRow
                  title={t('username')}
                  description={t('usernamePersistenceIsNotConfigured')}
                  trailing={
                     <span className="text-xs text-muted-foreground">{tCommon('unavailable')}</span>
                  }
               />
            </SettingsCard>
         </SettingsSection>

         <SettingsSection title={t('workspaceAccess')}>
            <SettingsCard>
               <SettingsRow
                  title={t('removeYourselfFromWorkspace')}
                  description={t('workspaceMembershipChangesRequireAn')}
                  trailing={
                     <span className="text-xs text-muted-foreground">{tCommon('unavailable')}</span>
                  }
               />
            </SettingsCard>
         </SettingsSection>
      </SettingsShell>
   );
}
