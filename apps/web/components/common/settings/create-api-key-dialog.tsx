'use client';

import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCreateApiKey } from '@/hooks/queries';
import { API_BASE_URL } from '@/lib/api/base-url';
import { Loader2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { CopyField } from './copy-field';
import { useTranslations } from 'use-intl';

export const MCP_URL = `${API_BASE_URL}/mcp`;

export function CreateApiKeyDialog({ onClose }: { onClose: () => void }) {
   const t = useTranslations('settings');
   const tCommon = useTranslations('common');

   const [name, setName] = useState('');
   const [key, setKey] = useState<string | null>(null);
   const createKey = useCreateApiKey();

   const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      createKey.mutate(name.trim(), { onSuccess: (created) => setKey(created.key) });
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent
            className="sm:max-w-lg"
            // The key cannot be shown again, so a stray click must not close it.
            onInteractOutside={(event) => key && event.preventDefault()}
         >
            {key ? (
               <>
                  <DialogHeader>
                     <DialogTitle>{t('copyYourApiKey')}</DialogTitle>
                     <DialogDescription>{t('thisIsTheOnlyTime')}</DialogDescription>
                  </DialogHeader>
                  <div className="min-w-0 space-y-4 py-2">
                     <CopyField label={t('apiKey')} value={key} />
                     <CopyField
                        label={t('claudeCodeCommand')}
                        value={`claude mcp add --transport http circle ${MCP_URL} --header "Authorization: Bearer ${key}"`}
                     />
                  </div>
                  <DialogFooter>
                     <Button type="button" onClick={onClose}>
                        {t('done')}
                     </Button>
                  </DialogFooter>
               </>
            ) : (
               <form onSubmit={handleSubmit}>
                  <DialogHeader>
                     <DialogTitle>{t('createApiKey')}</DialogTitle>
                     <DialogDescription>{t('useOneKeyPerDevice')}</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-2 py-4">
                     <Label htmlFor="api-key-name">{tCommon('name')}</Label>
                     <Input
                        id="api-key-name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder={t('claudeCodeOnMyLaptop')}
                        maxLength={100}
                        autoFocus
                        disabled={createKey.isPending}
                     />
                  </div>
                  <DialogFooter>
                     <Button type="button" variant="ghost" onClick={onClose}>
                        {tCommon('cancel')}
                     </Button>
                     <Button type="submit" disabled={createKey.isPending || !name.trim()}>
                        {createKey.isPending && <Loader2 className="size-3.5 animate-spin" />}
                        {t('create')}
                     </Button>
                  </DialogFooter>
               </form>
            )}
         </DialogContent>
      </Dialog>
   );
}
