'use client';

import { Loader2, RotateCw } from 'lucide-react';
import { useTranslations } from 'use-intl';
import QueryErrorState from '@/components/common/query-error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
   Command,
   CommandEmpty,
   CommandGroup,
   CommandInput,
   CommandItem,
   CommandList,
} from '@/components/ui/command';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useLarkChats, useLinkLarkGroup } from '@/hooks/queries/use-target-notifications-query';
import { useReturnFocus } from '@/hooks/use-return-focus';
import { matchesSearch } from '@/lib/search-text';
import { type LarkChat, larkErrorCode, type LarkGroupScope } from '@/services/lark-groups.service';
import { IntegrationsLink } from './integrations-link';

interface LarkGroupPickerDialogProps {
   workspaceId: string;
   /** What the chosen group will follow. */
   scope: LarkGroupScope;
   description: string;
   onClose: () => void;
}

interface ChatListProps {
   chats: LarkChat[];
   /** The chat being linked; the others wait for it. */
   linkingId: string | undefined;
   onSelect: (chatId: string) => void;
}

function ChatList({ chats, linkingId, onSelect }: ChatListProps) {
   const t = useTranslations('targets');
   const tProjects = useTranslations('projects');

   return (
      <Command
         className="min-w-0 rounded-lg border"
         filter={(_, search, keywords) =>
            matchesSearch(keywords?.join(' ') ?? '', search) ? 1 : 0
         }
      >
         <CommandInput autoFocus placeholder={t('searchGroups')} />
         <CommandList>
            <CommandEmpty>{t('noMatchingGroup')}</CommandEmpty>
            <CommandGroup>
               {chats.map(({ chatId, name, linked }) => {
                  const label = name || tProjects('larkGroup');
                  return (
                     <CommandItem
                        key={chatId}
                        value={chatId}
                        keywords={[label]}
                        disabled={linked || linkingId !== undefined}
                        onSelect={() => onSelect(chatId)}
                     >
                        <span className="min-w-0 flex-1 break-words">{label}</span>
                        {linked && <Badge variant="secondary">{t('linked')}</Badge>}
                        {linkingId === chatId && <Loader2 className="size-4 animate-spin" />}
                     </CommandItem>
                  );
               })}
            </CommandGroup>
         </CommandList>
      </Command>
   );
}

/** Mounted only while open, so the groups are always read again from Lark. */
export function LarkGroupPickerDialog({
   workspaceId,
   scope,
   description,
   onClose,
}: LarkGroupPickerDialogProps) {
   const t = useTranslations('targets');
   const tCommon = useTranslations('common');
   const returnFocus = useReturnFocus();
   const { data, error, isPending, isFetching, refetch } = useLarkChats(scope);
   const link = useLinkLarkGroup(scope);

   const renderReload = (label: string) => (
      <Button size="sm" variant="outline" disabled={isFetching} onClick={() => void refetch()}>
         <RotateCw className={isFetching ? 'size-3.5 animate-spin' : 'size-3.5'} />
         {label}
      </Button>
   );

   const renderError = () => {
      switch (larkErrorCode(error)) {
         case 'lark_missing_scope':
            return (
               <div role="alert" className="space-y-3 text-sm">
                  <p>{t('larkMissingScope')}</p>
                  {renderReload(tCommon('retry'))}
               </div>
            );
         case 'lark_auth':
            return (
               <div role="alert" className="space-y-2 text-sm">
                  <p>{t('larkWrongCredentials')}</p>
                  <IntegrationsLink workspaceId={workspaceId}>
                     {t('openIntegrations')}
                  </IntegrationsLink>
               </div>
            );
         default:
            return (
               <QueryErrorState
                  compact
                  subject={t('larkGroupsSubject')}
                  error={error}
                  onRetry={() => void refetch()}
               />
            );
      }
   };

   const renderChats = () => {
      if (isPending) {
         return (
            <div
               className="space-y-2"
               role="status"
               aria-busy="true"
               aria-label={t('loadingLarkGroups')}
            >
               <Skeleton className="h-9" />
               <Skeleton className="h-9" />
               <Skeleton className="h-9" />
            </div>
         );
      }
      if (!data) return renderError();
      if (data.items.length === 0) {
         return (
            <div className="space-y-3 rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
               <p>{t('botInNoGroup')}</p>
               {renderReload(t('reload'))}
            </div>
         );
      }
      return (
         <>
            <ChatList
               chats={data.items}
               linkingId={link.isPending ? link.variables : undefined}
               onSelect={(chatId) => link.mutate(chatId, { onSuccess: onClose })}
            />
            <p className="text-xs text-muted-foreground">{t('groupNotListed')}</p>
         </>
      );
   };

   return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
         <DialogContent className="sm:max-w-md" onCloseAutoFocus={returnFocus}>
            <DialogHeader>
               <DialogTitle>{t('connectALarkGroup')}</DialogTitle>
               <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {renderChats()}
         </DialogContent>
      </Dialog>
   );
}
