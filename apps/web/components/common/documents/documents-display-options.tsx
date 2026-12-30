'use client';

import * as React from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import {
   useDocumentsDisplayStore,
   DocOrdering,
   DocumentsViewType,
} from '@/store/documents-display-store';
import { Images, LayoutGrid, List, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'use-intl';

const VIEW_TYPES: { value: DocumentsViewType; icon: React.ElementType }[] = [
   { value: 'list', icon: List },
   { value: 'grid', icon: LayoutGrid },
   { value: 'gallery', icon: Images },
];

export function DocumentsDisplayOptions() {
   const t = useTranslations('workspace');

   const { viewType, ordering, pinToTop, setViewType, setOrdering, setPinToTop } =
      useDocumentsDisplayStore();

   return (
      <Popover>
         <PopoverTrigger asChild>
            <Button size="xs" variant="ghost" aria-label={t('displayOptions')}>
               <SlidersHorizontal className="size-4" />
            </Button>
         </PopoverTrigger>
         <PopoverContent align="end" className="w-80 p-3 flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-1.5">
               {VIEW_TYPES.map(({ value, icon: Icon }) => (
                  <Button
                     key={value}
                     size="sm"
                     variant="outline"
                     aria-pressed={viewType === value}
                     onClick={() => setViewType(value)}
                     className={cn(
                        'rounded-full text-xs',
                        viewType === value
                           ? 'bg-accent'
                           : 'bg-transparent font-normal text-muted-foreground'
                     )}
                  >
                     <Icon className="size-4" />
                     {t(value)}
                  </Button>
               ))}
            </div>

            <div className="flex items-center justify-between">
               <span className="text-xs text-muted-foreground">{t('orderBy')}</span>
               <Select value={ordering} onValueChange={(val: DocOrdering) => setOrdering(val)}>
                  <SelectTrigger className="w-32 h-7 text-xs">
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="name">{t('nameAZ')}</SelectItem>
                     <SelectItem value="updatedAt">{t('lastEdited')}</SelectItem>
                     <SelectItem value="createdAt">{t('dateCreated')}</SelectItem>
                  </SelectContent>
               </Select>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-border/40">
               <span className="text-xs text-muted-foreground">{t('pinFavoritesToTop')}</span>
               <input
                  type="checkbox"
                  checked={pinToTop}
                  onChange={(e) => setPinToTop(e.target.checked)}
                  className="rounded border-border cursor-pointer"
               />
            </div>
         </PopoverContent>
      </Popover>
   );
}
