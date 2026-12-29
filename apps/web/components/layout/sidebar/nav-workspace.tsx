'use client';

import {
   Box,
   Compass,
   ContactRound,
   FileText,
   Layers,
   LucideIcon,
   Settings,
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
import { CustomizeSidebarDialog } from './customize-sidebar-dialog';
import { ROUTES } from '@/constants/routes';
import { useIsCostsHidden } from '@/hooks/queries/use-costs-query';

interface WorkspaceNavItem {
   key: SidebarItemKey;
   name: string;
   icon: LucideIcon;
   /** Resolves URL given orgId */
   getUrl: (orgId: string) => string;
}

const WORKSPACE_NAV: WorkspaceNavItem[] = [
   {
      key: 'initiatives',
      name: 'Initiatives',
      icon: Compass,
      getUrl: (orgId) => ROUTES.WORKSPACE.INITIATIVES(orgId),
   },
   {
      key: 'projects',
      name: 'Projects',
      icon: Box,
      getUrl: (orgId) => ROUTES.WORKSPACE.PROJECTS(orgId),
   },
   { key: 'views', name: 'Views', icon: Layers, getUrl: (orgId) => ROUTES.WORKSPACE.VIEWS(orgId) },
   {
      key: 'documents',
      name: 'Documents',
      icon: FileText,
      getUrl: (orgId) => ROUTES.WORKSPACE.DOCUMENTS(orgId),
   },
   {
      key: 'costs',
      name: 'Chi phí',
      icon: Wallet,
      getUrl: (orgId) => ROUTES.WORKSPACE.COSTS(orgId),
   },
   {
      key: 'teams',
      name: 'Teams',
      icon: ContactRound,
      getUrl: (orgId) => ROUTES.WORKSPACE.TEAMS(orgId),
   },
   {
      key: 'members',
      name: 'Members',
      icon: UserRound,
      getUrl: (orgId) => ROUTES.WORKSPACE.MEMBERS(orgId),
   },
];

export function NavWorkspace() {
   const { orgId } = useParams<{ orgId: string }>();
   const pathname = usePathname();
   const { visibility, order } = useSidebarPrefsStore();
   const costsHidden = useIsCostsHidden();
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
         (mounted ? isSidebarItemVisible(visibility[item.key], 0) : true)
   );

   return (
      <SidebarGroup className="group-data-[collapsible=icon]:hidden">
         <SidebarGroupLabel>Workspace</SidebarGroupLabel>
         <SidebarGroupAction
            type="button"
            aria-label="Customize sidebar"
            title="Customize sidebar"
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
                        <span>{item.name}</span>
                     </Link>
                  </SidebarMenuButton>
               </SidebarMenuItem>
            ))}
         </SidebarMenu>
         <CustomizeSidebarDialog open={customizeOpen} onOpenChange={setCustomizeOpen} />
      </SidebarGroup>
   );
}
