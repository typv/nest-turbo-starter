'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import {
   SidebarGroup,
   SidebarGroupLabel,
   SidebarMenu,
   SidebarMenuButton,
   SidebarMenuItem,
} from '@/components/ui/sidebar';
import { featuresItems } from '@/lib/sidebar-catalog';
import { useTranslations } from 'use-intl';

export function NavFeatures() {
   const t = useTranslations('layout');

   const pathname = usePathname();

   return (
      <SidebarGroup className="group-data-[collapsible=icon]:hidden">
         <SidebarGroupLabel>{t('features')}</SidebarGroupLabel>
         <SidebarMenu>
            {featuresItems.map((item) => (
               <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild isActive={pathname === item.url}>
                     <Link href={item.url}>
                        <item.icon className="size-4" />
                        <span>{t(item.nameKey)}</span>
                     </Link>
                  </SidebarMenuButton>
               </SidebarMenuItem>
            ))}
         </SidebarMenu>
      </SidebarGroup>
   );
}
