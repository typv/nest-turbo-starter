'use client';

import { Button } from '@/components/ui/button';
import { SlidersHorizontal } from 'lucide-react';
import { Filter } from './filter';
import { useTranslations } from 'use-intl';

export default function HeaderOptions() {
   const t = useTranslations('layout');

   return (
      <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10">
         <Filter />
         <Button className="relative" size="xs" variant="secondary">
            <SlidersHorizontal className="size-4" />
            <span className="hidden sm:inline ml-1">{t('display')}</span>
         </Button>
      </div>
   );
}
