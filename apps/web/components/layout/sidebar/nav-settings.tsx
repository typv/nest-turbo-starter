'use client';

import {
   SidebarGroup,
   SidebarGroupLabel,
   SidebarMenu,
   SidebarMenuButton,
   SidebarMenuItem,
} from '@/components/ui/sidebar';
import {
   Bell,
   Blocks,
   Compass,
   FileText,
   Flame,
   HeartHandshake,
   KeyRound,
   LucideIcon,
   MessageCircleQuestion,
   Rocket,
   Settings,
   Smile,
   Tag,
   Target,
   UserRound,
   Users,
   Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { PLACEHOLDER_SECTIONS } from '@/components/common/settings/placeholder-sections';
import type { MessageKey } from '@/i18n/types';
import { useTranslations } from 'use-intl';

interface SettingsNavItem {
   nameKey: MessageKey<'layout'>;
   /** Path under /{orgId}. */
   url: string;
   icon: LucideIcon;
}

/** Keep unsupported settings out of the production navigation. */
const HIDDEN_SETTINGS_SECTIONS = new Set(Object.keys(PLACEHOLDER_SECTIONS));

interface SettingsNavGroup {
   labelKey: MessageKey<'layout'>;
   items: SettingsNavItem[];
}

/** Linear-style settings navigation. */
export const settingsNav: SettingsNavGroup[] = [
   {
      labelKey: 'personal',
      items: [
         { nameKey: 'preferences', url: '/settings/preferences', icon: Settings },
         { nameKey: 'profile', url: '/settings/profile', icon: UserRound },
         { nameKey: 'notifications', url: '/settings/notifications', icon: Bell },
         // { name: 'Code & reviews', url: '/settings/code-and-reviews', icon: Code },
         { nameKey: 'securityAccess', url: '/settings/security', icon: KeyRound },
         { nameKey: 'connectedAccounts', url: '/settings/connected-accounts', icon: Users },
      ],
   },
   {
      labelKey: 'issues',
      items: [
         { nameKey: 'labels', url: '/settings/issue-labels', icon: Tag },
         { nameKey: 'templates', url: '/settings/issue-templates', icon: FileText },
         { nameKey: 'slas', url: '/settings/slas', icon: Flame },
      ],
   },
   {
      labelKey: 'projects',
      items: [
         { nameKey: 'labels', url: '/settings/project-labels', icon: Tag },
         { nameKey: 'templates', url: '/settings/project-templates', icon: FileText },
         { nameKey: 'statuses', url: '/settings/project-statuses', icon: Target },
         { nameKey: 'updates', url: '/settings/project-updates', icon: Zap },
      ],
   },
   {
      labelKey: 'features',
      items: [
         { nameKey: 'initiatives', url: '/settings/initiatives', icon: Compass },
         { nameKey: 'documents', url: '/settings/documents', icon: FileText },
         { nameKey: 'customerRequests', url: '/settings/customer-requests', icon: HeartHandshake },
         { nameKey: 'releases', url: '/settings/releases', icon: Rocket },
         { nameKey: 'pulse', url: '/settings/pulse', icon: Zap },
         { nameKey: 'asks', url: '/settings/asks', icon: MessageCircleQuestion },
         { nameKey: 'emojis', url: '/settings/emojis', icon: Smile },
         { nameKey: 'integrations', url: '/settings/integrations', icon: Blocks },
      ],
   },
];

export function NavSettings() {
   const t = useTranslations('layout');
   const { orgId } = useParams<{ orgId: string }>();
   const pathname = usePathname();

   return (
      <>
         {settingsNav.map((group) => {
            const visibleItems = group.items.filter(
               (item) => !HIDDEN_SETTINGS_SECTIONS.has(item.url.replace('/settings/', ''))
            );
            if (visibleItems.length === 0) return null;
            return (
               <SidebarGroup
                  key={t(group.labelKey)}
                  className="group-data-[collapsible=icon]:hidden"
               >
                  <SidebarGroupLabel>{t(group.labelKey)}</SidebarGroupLabel>
                  <SidebarMenu>
                     {visibleItems.map((item) => {
                        const href = `/${orgId}${item.url}`;
                        const isActive = pathname === href;
                        return (
                           <SidebarMenuItem key={`${t(group.labelKey)}-${t(item.nameKey)}`}>
                              <SidebarMenuButton asChild isActive={isActive}>
                                 <Link href={href}>
                                    <item.icon className="size-4" />
                                    <span>{t(item.nameKey)}</span>
                                 </Link>
                              </SidebarMenuButton>
                           </SidebarMenuItem>
                        );
                     })}
                  </SidebarMenu>
               </SidebarGroup>
            );
         })}
      </>
   );
}
