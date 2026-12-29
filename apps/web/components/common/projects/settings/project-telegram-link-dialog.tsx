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
import {
   telegramIntegrationKey,
   telegramIntegrationService,
   type TelegramScope,
   TelegramSubscription,
} from '@/services/project-telegram-integration.service';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, Copy, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

interface ProjectTelegramLinkDialogProps {
   scope: TelegramScope;
   /** What will be posted to the group. */
   description: string;
   open: boolean;
   onOpenChange: (open: boolean) => void;
}

function useSecondsLeft(expiresAt: string | undefined) {
   const [now, setNow] = useState(() => Date.now());
   useEffect(() => {
      if (!expiresAt) return;
      const timer = setInterval(() => setNow(Date.now()), 1000);
      return () => clearInterval(timer);
   }, [expiresAt]);
   return expiresAt ? Math.max(0, Math.floor((Date.parse(expiresAt) - now) / 1000)) : 0;
}

/** Identity + state of each group, so re-linking an existing group is noticed too. */
function snapshotOf(subscriptions: TelegramSubscription[]) {
   return new Map(subscriptions.map((s) => [s.id, `${s.status}|${s.updatedAt}`]));
}

/**
 * Creates a one-time code and walks the admin through `/link CODE` in Telegram.
 * Polls the linked groups and closes itself once the new group shows up.
 */
export function ProjectTelegramLinkDialog({
   scope,
   description,
   open,
   onOpenChange,
}: ProjectTelegramLinkDialogProps) {
   const t = useTranslations('projects');

   const [copied, setCopied] = useState(false);
   const known = useRef<Map<string, string> | null>(null);
   const createCode = useMutation({
      mutationFn: () => telegramIntegrationService.createLinkCode(scope),
   });
   const secondsLeft = useSecondsLeft(createCode.data?.expiresAt);
   const integration = useQuery({
      queryKey: telegramIntegrationKey(scope),
      queryFn: () => telegramIntegrationService.get(scope),
      refetchInterval: open && createCode.isSuccess && secondsLeft > 0 ? 3000 : false,
   });

   const { mutate: requestCode, reset: resetCode } = createCode;
   const { refetch } = integration;
   useEffect(() => {
      if (!open) return;
      let cancelled = false;
      known.current = null;
      // Snapshot fresh server state (not the cache) before the code can be used.
      const start = async () => {
         const result = await refetch();
         if (cancelled) return;
         known.current = snapshotOf(result.data?.subscriptions ?? []);
         requestCode();
      };
      void start();
      return () => {
         cancelled = true;
         resetCode();
         setCopied(false);
      };
   }, [open, refetch, requestCode, resetCode]);

   useEffect(() => {
      if (!open || !known.current || !integration.data) return;
      const snapshot = known.current;
      const linked = integration.data.subscriptions.find(
         (s) => s.status === 'active' && snapshot.get(s.id) !== `${s.status}|${s.updatedAt}`
      );
      if (linked) {
         toast.success(t('telegramConnected', { name: linked.chatTitle ?? t('telegramGroup') }));
         onOpenChange(false);
      }
   }, [integration.data, open, onOpenChange, t]);

   const code = createCode.data;
   const botUsername = code?.botUsername ?? integration.data?.botUsername;
   const copyCommand = async () => {
      if (!code) return;
      await navigator.clipboard.writeText(code.command);
      setCopied(true);
   };

   return (
      <Dialog open={open} onOpenChange={onOpenChange}>
         <DialogContent className="sm:max-w-md">
            <DialogHeader>
               <DialogTitle>{t('connectATelegramGroup')}</DialogTitle>
               <DialogDescription>{description}</DialogDescription>
            </DialogHeader>

            {createCode.isPending && (
               <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> {t('creatingALinkCode')}
               </p>
            )}
            {createCode.isError && (
               <p className="text-sm text-destructive" role="alert">
                  {createCode.error instanceof Error
                     ? createCode.error.message
                     : t('couldNotCreateALink')}
               </p>
            )}
            {code && (
               <ol className="flex flex-col gap-4 text-sm list-decimal pl-5">
                  <li>
                     {t('add')}{' '}
                     {botUsername ? (
                        <a
                           className="font-medium underline underline-offset-2"
                           href={`https://t.me/${botUsername}?startgroup=link`}
                           target="_blank"
                           rel="noreferrer"
                        >
                           @{botUsername}
                        </a>
                     ) : (
                        t('theCircleBot')
                     )}{' '}
                     {t('toYourTelegramGroup')}
                  </li>
                  <li className="flex flex-col gap-2">
                     {t('sendThisMessageInThe')}
                     <div className="flex items-center gap-2">
                        <code className="flex-1 rounded-md border bg-muted px-3 py-2 font-mono text-sm">
                           {code.command}
                        </code>
                        <Button
                           type="button"
                           variant="outline"
                           size="icon"
                           onClick={copyCommand}
                           aria-label={t('copyLinkCommand')}
                        >
                           {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                        </Button>
                     </div>
                     <span className="text-xs text-muted-foreground" aria-live="polite">
                        {secondsLeft > 0
                           ? t('codeExpiresInWaitingFor', {
                                value: Math.floor(secondsLeft / 60),
                                value2: String(secondsLeft % 60).padStart(2, '0'),
                             })
                           : t('thisCodeHasExpired')}
                     </span>
                  </li>
               </ol>
            )}

            {code && secondsLeft === 0 && (
               <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => requestCode()}>
                     {t('newCode')}
                  </Button>
               </DialogFooter>
            )}
         </DialogContent>
      </Dialog>
   );
}
