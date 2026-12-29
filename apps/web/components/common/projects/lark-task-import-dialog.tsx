'use client';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { larkIntegrationService, type LarkChatMessage } from '@/services/lark-integration.service';
import { issuesService } from '@/services/issues.service';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MessageSquarePlus, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { Translator } from '@/i18n/types';
import { useFormatters } from '@/i18n/use-formatters';
import { useTranslations } from 'use-intl';

interface LarkTaskImportDialogProps {
   projectId: string;
   workspaceId: string;
}

function toTitle(text: string): string {
   const line = text.split('\n').find((part) => part.trim().length > 0) ?? text;
   const clean = line.replace(/\s+/g, ' ').trim();
   return clean.length > 120 ? `${clean.slice(0, 117)}...` : clean;
}

function toDescription(
   message: LarkChatMessage,
   t: Translator<'projects'>,
   formatDateTime: (date: Date) => string
): string {
   const when = new Date(message.createTime);
   const stamp = Number.isFinite(when.getTime()) ? formatDateTime(when) : '';
   return `${message.text.trim()}\n\n— ${t('larkSource')}${stamp ? ` · ${stamp}` : ''}`;
}

/**
 * Pulls the configured Lark group's recent messages and
 * turns ticked messages into issues in the current project. No AI involved —
 * the message text becomes the issue title/description.
 */
export function LarkTaskImportDialog({ projectId, workspaceId }: LarkTaskImportDialogProps) {
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');
   const { formatDateTime } = useFormatters();

   const [open, setOpen] = useState(false);
   const [selected, setSelected] = useState<Set<string>>(new Set());
   const [hours, setHours] = useState('72');
   const [saving, setSaving] = useState(false);
   const queryClient = useQueryClient();

   const parsedHours = Math.max(1, Math.min(Number(hours) || 72, 24 * 7));

   const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
      queryKey: ['lark-messages', workspaceId, parsedHours],
      queryFn: () => larkIntegrationService.listMessages(workspaceId, { hours: parsedHours }),
      enabled: open,
      retry: false,
   });

   const messages = useMemo(
      () => (data?.messages ?? []).filter((message) => message.text.trim().length > 0),
      [data]
   );

   const toggle = (id: string) => {
      setSelected((prev) => {
         const next = new Set(prev);
         if (next.has(id)) next.delete(id);
         else next.add(id);
         return next;
      });
   };

   const allSelected = messages.length > 0 && messages.every((m) => selected.has(m.id));
   const toggleAll = () => {
      setSelected(allSelected ? new Set() : new Set(messages.map((m) => m.id)));
   };

   const handleCreate = async () => {
      const picked = messages.filter((message) => selected.has(message.id));
      if (picked.length === 0) return;
      setSaving(true);
      let created = 0;
      for (const message of picked) {
         try {
            await issuesService.createIssue({
               title: toTitle(message.text) || t('larkUntitled'),
               description: toDescription(message, t, formatDateTime),
               projectId,
            });
            created += 1;
         } catch (err) {
            toast.error(
               t('larkCreateFailed', {
                  reason: err instanceof Error ? err.message : t('larkUnknownReason'),
               })
            );
            break;
         }
      }
      setSaving(false);
      if (created > 0) {
         await queryClient.invalidateQueries({ queryKey: ['issues'] });
         await queryClient.invalidateQueries({ queryKey: ['project'] });
         toast.success(t('larkCreated', { count: created }));
         setSelected(new Set());
         setOpen(false);
      }
   };

   return (
      <>
         <Button
            variant="ghost"
            size="xs"
            className="gap-1.5 text-xs text-muted-foreground"
            onClick={() => setOpen(true)}
            title={t('larkButtonHint')}
         >
            <MessageSquarePlus className="size-3.5" />
            {t('larkImport')}
         </Button>

         <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-w-2xl">
               <DialogHeader>
                  <DialogTitle>{t('larkImport')}</DialogTitle>
                  <DialogDescription>{t('larkImportHint')}</DialogDescription>
               </DialogHeader>

               <div className="flex items-center gap-2 py-2">
                  <span className="text-xs text-muted-foreground shrink-0">{t('larkWithin')}</span>
                  <Input
                     type="number"
                     min={1}
                     max={168}
                     value={hours}
                     onChange={(event) => setHours(event.target.value)}
                     className="h-8 w-20 text-xs"
                  />
                  <span className="text-xs text-muted-foreground">{t('larkHours')}</span>
                  <Button
                     type="button"
                     variant="ghost"
                     size="sm"
                     className="h-8 gap-1 text-xs"
                     onClick={() => void refetch()}
                     disabled={isFetching}
                  >
                     <RefreshCw className={isFetching ? 'size-3.5 animate-spin' : 'size-3.5'} />
                     {t('larkReload')}
                  </Button>
                  {messages.length > 0 && (
                     <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs ml-auto"
                        onClick={toggleAll}
                     >
                        {allSelected ? t('larkClearSelection') : t('larkSelectAll')}
                     </Button>
                  )}
               </div>

               <div className="max-h-[50vh] overflow-y-auto rounded-md border divide-y">
                  {isLoading ? (
                     <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        {t('larkLoading')}
                     </div>
                  ) : isError ? (
                     <div className="p-4 text-sm text-muted-foreground space-y-1">
                        <p className="text-destructive font-medium">{t('larkLoadFailed')}</p>
                        <p className="text-xs">
                           {error instanceof Error ? error.message : t('larkUnknownReason')}
                        </p>
                        <p className="text-xs">
                           {t.rich('larkPermissionHint', {
                              code: (chunks) => <code>{chunks}</code>,
                           })}
                        </p>
                     </div>
                  ) : messages.length === 0 ? (
                     <p className="p-4 text-sm text-muted-foreground">
                        {t('larkNoMessages', { hours: parsedHours })}
                     </p>
                  ) : (
                     messages.map((message) => (
                        <label
                           key={message.id}
                           className="flex items-start gap-3 p-3 text-sm cursor-pointer hover:bg-accent/30"
                        >
                           <Checkbox
                              checked={selected.has(message.id)}
                              onCheckedChange={() => toggle(message.id)}
                              className="mt-0.5"
                           />
                           <span className="min-w-0 flex-1">
                              <span className="block whitespace-pre-wrap break-words">
                                 {message.text.trim().slice(0, 500)}
                              </span>
                              <span className="block text-[11px] text-muted-foreground mt-1">
                                 {Number.isFinite(new Date(message.createTime).getTime())
                                    ? formatDateTime(new Date(message.createTime))
                                    : t('larkUnknownTime')}
                                 {message.id ? ` · ${message.id}` : ''}
                              </span>
                           </span>
                        </label>
                     ))
                  )}
               </div>

               <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                     {tCommon('cancel')}
                  </Button>
                  <Button
                     type="button"
                     onClick={() => void handleCreate()}
                     disabled={saving || selected.size === 0}
                  >
                     {saving && <Loader2 className="size-3.5 animate-spin" />}
                     {t('larkCreate', { count: selected.size })}
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>
      </>
   );
}
