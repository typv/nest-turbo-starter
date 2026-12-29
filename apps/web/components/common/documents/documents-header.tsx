'use client';

import { SidebarTrigger } from '@/components/ui/sidebar';
import { useTranslations } from 'use-intl';

export default function DocumentsHeader() {
   const t = useTranslations('workspace');

   return (
      <div className="w-full flex items-center gap-2 border-b py-1.5 px-6 h-10">
         <SidebarTrigger />
         <span className="text-sm font-medium">{t('documents')}</span>
      </div>
   );
}
