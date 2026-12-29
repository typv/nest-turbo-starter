'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Check, Copy } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

export function CopyButton({ label, value }: { label: string; value: string }) {
   const t = useTranslations('settings');

   const [copied, setCopied] = useState(false);

   const copy = async () => {
      try {
         await navigator.clipboard.writeText(value);
         setCopied(true);
         window.setTimeout(() => setCopied(false), 2000);
      } catch {
         toast.error(t('couldNotCopySelectThe'));
      }
   };

   return (
      <Button
         type="button"
         variant="outline"
         size="icon"
         className="shrink-0"
         aria-label={t('copyLabel', { label })}
         onClick={() => void copy()}
      >
         {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      </Button>
   );
}

/** Read-only value with a copy button. */
export function CopyField({ label, value }: { label: string; value: string }) {
   const id = useId();

   return (
      <div className="space-y-2">
         <Label htmlFor={id}>{label}</Label>
         <div className="flex gap-2">
            <Input
               id={id}
               value={value}
               readOnly
               className="font-mono text-xs"
               onFocus={(event) => event.target.select()}
            />
            <CopyButton label={label} value={value} />
         </div>
      </div>
   );
}
