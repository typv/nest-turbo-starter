'use client';

import * as React from 'react';
import { Maximize2 } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';

/** Names the block and holds its buttons, so that they never cover the picture. */
export function DiagramToolbar({ label, children }: { label: string; children?: React.ReactNode }) {
   return (
      <div
         contentEditable={false}
         className="flex min-h-9 select-none items-center justify-between gap-2 border-b border-border/60 px-3 py-1"
      >
         <span className="min-w-0 truncate text-xs text-muted-foreground">{label}</span>
         <div className="flex shrink-0 items-center gap-1">{children}</div>
      </div>
   );
}

export function EnlargeButton({ onClick }: { onClick: () => void }) {
   const t = useTranslations('diagrams');
   return (
      <Button
         type="button"
         size="xs"
         variant="ghost"
         onMouseDown={(event) => event.preventDefault()}
         onClick={(event) => {
            event.stopPropagation();
            onClick();
         }}
      >
         <Maximize2 className="size-3.5" />
         {t('enlarge')}
      </Button>
   );
}
