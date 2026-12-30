'use client';

import { SidebarTrigger } from '@/components/ui/sidebar';
import { useTranslations } from 'use-intl';

export default function UptimeHeader() {
   const t = useTranslations('uptime');

   return (
      <div className="w-full flex items-center gap-2 border-b py-1.5 px-6 h-10">
         <SidebarTrigger />
         <h1 className="text-sm font-medium">{t('uptime')}</h1>
      </div>
   );
}
