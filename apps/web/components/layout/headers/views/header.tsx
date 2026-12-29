'use client';

import { SidebarTrigger } from '@/components/ui/sidebar';
import { CreateViewDialog } from '@/components/common/views/create-view-dialog';
import { useTranslations } from 'use-intl';

export default function Header() {
   const tCommon = useTranslations('common');

   return (
      <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10">
         <div className="flex items-center gap-2">
            <SidebarTrigger />
            <span className="text-sm font-medium">{tCommon('views')}</span>
         </div>
         <CreateViewDialog />
      </div>
   );
}
