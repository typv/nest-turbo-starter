'use client';

import { RotateCw } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface GroupsNotLoadedProps {
   isError: boolean;
   onRetry: () => void;
}

/** Shown where notifications cannot be changed because the groups of a channel are missing. */
export function GroupsNotLoaded({ isError, onRetry }: GroupsNotLoadedProps) {
   const t = useTranslations('targets');
   const tCommon = useTranslations('common');

   if (!isError) return <Skeleton className="h-9" />;
   return (
      <div role="alert" className="flex items-center justify-between gap-3 text-sm">
         <p className="min-w-0 text-destructive-foreground">{t('groupsNotLoaded')}</p>
         <Button type="button" size="xs" variant="outline" onClick={onRetry}>
            <RotateCw className="size-3.5" />
            {tCommon('retry')}
         </Button>
      </div>
   );
}
