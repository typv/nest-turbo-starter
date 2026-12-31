'use client';

import {
   Activity,
   Box,
   CalendarCheck,
   Compass,
   ContactRound,
   FileText,
   Layers,
   LucideIcon,
   Settings,
   Target,
   UserRound,
   Wallet,
} from 'lucide-react';

import {
   SidebarGroup,
   SidebarGroupAction,
   SidebarGroupLabel,
   SidebarMenu,
   SidebarMenuButton,
   SidebarMenuItem,
} from '@/components/ui/sidebar';
import {
   isSidebarItemVisible,
   resolveOrder,
   SidebarItemKey,
   useSidebarPrefsStore,
} from '@/store/sidebar-prefs-store';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CustomizeSidebarDialog, HIDDEN_FROM_GUESTS } from './customize-sidebar-dialog';
import { ROUTES } from '@/constants/routes';
import { useIsCostsHidden } from '@/hooks/queries/use-costs-query';
import { useIsWorkspaceGuest } from '@/hooks/queries/use-workspaces-query';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

interface WorkspaceNavItem {
   key: SidebarItemKey;
   nameKey: MessageKey<'layout'>;
   icon: LucideIcon;
   /** Resolves URL given orgId */
   getUrl: (orgId: string) => string;
}

const WORKSPACE_NAV: WorkspaceNavItem[] = [
   {
      key: 'initiatives',
      nameKey: 'initiatives',
      icon: Compass,
      getUrl: (orgId) => ROUTES.WORKSPACE.INITIATIVES(orgId),
   },
   {
      key: 'projects',
      nameKey: 'projects',
      icon: Box,
      getUrl: (orgId) => ROUTES.WORKSPACE.PROJECTS(orgId),
   },
   {
      key: 'views',
      nameKey: 'views',
      icon: Layers,
      getUrl: (orgId) => ROUTES.WORKSPACE.VIEWS(orgId),
   },
   {
      key: 'documents',
      nameKey: 'documents',
      icon: FileText,
      getUrl: (orgId) => ROUTES.WORKSPACE.DOCUMENTS(orgId),
   },
   {
      key: 'costs',
      nameKey: 'costs',
      icon: Wallet,
      getUrl: (orgId) => ROUTES.WORKSPACE.COSTS(orgId),
   },
   {
      key: 'targets',
      nameKey: 'targets',
      icon: Target,
      getUrl: (orgId) => ROUTES.WORKSPACE.TARGETS(orgId),
   },
   {
      key: 'recurring-tasks',
      nameKey: 'recurringTasks',
      icon: CalendarCheck,
      getUrl: (orgId) => ROUTES.WORKSPACE.RECURRING_TASKS(orgId),
   },
   {
      key: 'uptime',
      nameKey: 'uptime',
      icon: Activity,
      getUrl: (orgId) => ROUTES.WORKSPACE.UPTIME(orgId),
   },
   {
      key: 'teams',
      nameKey: 'teams',
      icon: ContactRound,
      getUrl: (orgId) => ROUTES.WORKSPACE.TEAMS(orgId),
   },
   {
      key: 'members',
      nameKey: 'members',
      icon: UserRound,
      getUrl: (orgId) => ROUTES.WORKSPACE.MEMBERS(orgId),
   },
];

export function NavWorkspace() {
   const t = useTranslations('layout');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const pathname = usePathname();
   const { visibility, order } = useSidebarPrefsStore();
   const costsHidden = useIsCostsHidden();
   const isGuest = useIsWorkspaceGuest();
   const [customizeOpen, setCustomizeOpen] = useState(false);
   const [mounted, setMounted] = useState(false);
   useEffect(() => setMounted(true), []);

   const orderedNav = mounted
      ? resolveOrder(
           order.workspace,
           WORKSPACE_NAV.map((item) => item.key)
        )
           .map((key) => WORKSPACE_NAV.find((item) => item.key === key))
           .filter((item): item is WorkspaceNavItem => Boolean(item))
      : WORKSPACE_NAV;

   const items = orderedNav.filter(
      (item) =>
         (item.key !== 'costs' || !costsHidden) &&
         (!HIDDEN_FROM_GUESTS.includes(item.key) || !isGuest) &&
         (mounted ? isSidebarItemVisible(visibility[item.key], 0) : true)
   );

   return (
      <SidebarGroup className="group-data-[collapsible=icon]:hidden">
         <SidebarGroupLabel>{tCommon('workspace')}</SidebarGroupLabel>
         <SidebarGroupAction
            type="button"
            aria-label={t('customizeSidebar')}
            title={t('customizeSidebar')}
            className="text-muted-foreground"
            onClick={() => setCustomizeOpen(true)}
         >
            <Settings />
         </SidebarGroupAction>
         <SidebarMenu>
            {items.map((item) => (
               <SidebarMenuItem key={item.key}>
                  <SidebarMenuButton asChild isActive={pathname === item.getUrl(orgId)}>
                     <Link href={item.getUrl(orgId)}>
                        <item.icon />
                        <span>{t(item.nameKey)}</span>
                     </Link>
                  </SidebarMenuButton>
               </SidebarMenuItem>
            ))}
         </SidebarMenu>
         <CustomizeSidebarDialog open={customizeOpen} onOpenChange={setCustomizeOpen} />
      </SidebarGroup>
   );
}
