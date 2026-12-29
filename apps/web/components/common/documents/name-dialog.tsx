'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useTranslations } from 'use-intl';

const ICONS = [
   '📁',
   '📄',
   '📆',
   '🎨',
   '📐',
   '🧪',
   '🔗',
   '🗂️',
   '✅',
   '🎯',
   '📚',
   '✍️',
   '🚀',
   '📋',
   '🛠️',
   '💡',
];

export interface NameDialogProps {
   title: string;
   submitLabel: string;
   initialName?: string;
   /** Shows the icon picker when set. */
   initialIcon?: string;
   onSubmit: (values: { name: string; icon?: string }) => Promise<unknown>;
   onClose: () => void;
}

/** Mounted only while open, so its fields always start from the initial values. */
export function NameDialog({
   title,
   submitLabel,
   initialName = '',
   initialIcon,
   onSubmit,
   onClose,
}: NameDialogProps) {
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const [name, setName] = React.useState(initialName);
   const [icon, setIcon] = React.useState(initialIcon);
   const [isSubmitting, setIsSubmitting] = React.useState(false);

   const handleSubmit = async (event: React.FormEvent) => {
      event.preventDefault();
      if (!name.trim() || isSubmitting) return;
      setIsSubmitting(true);
      try {
         await onSubmit({ name: name.trim(), icon });
         onClose();
      } catch {
         // The mutation already reported the failure; keep the dialog open.
         setIsSubmitting(false);
      }
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent className="sm:max-w-[440px]">
            <form onSubmit={handleSubmit} className="space-y-4">
               <DialogHeader>
                  <DialogTitle className="text-base">{title}</DialogTitle>
               </DialogHeader>
               <div className="space-y-1.5">
                  <Label htmlFor="drive-name">{tCommon('name')}</Label>
                  <Input
                     id="drive-name"
                     value={name}
                     maxLength={255}
                     autoFocus
                     disabled={isSubmitting}
                     onChange={(event) => setName(event.target.value)}
                  />
               </div>
               {initialIcon !== undefined && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={tCommon('icon')}>
                     {ICONS.map((emoji) => (
                        <Button
                           key={emoji}
                           type="button"
                           variant="ghost"
                           size="icon"
                           aria-pressed={icon === emoji}
                           aria-label={t('iconEmoji', { emoji })}
                           onClick={() => setIcon(emoji)}
                           className={cn(
                              'size-8 text-base',
                              icon === emoji && 'ring-2 ring-primary'
                           )}
                        >
                           {emoji}
                        </Button>
                     ))}
                  </div>
               )}
               <DialogFooter>
                  <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                     {tCommon('cancel')}
                  </Button>
                  <Button type="submit" size="sm" disabled={!name.trim() || isSubmitting}>
                     {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                     {submitLabel}
                  </Button>
               </DialogFooter>
            </form>
         </DialogContent>
      </Dialog>
   );
}
