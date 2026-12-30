'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { telegramMemberKeys } from '@/hooks/queries/keys';
import { telegramMembersService } from '@/services/telegram-members.service';
import { SettingsSection } from './shared';

/** Same rule as the server. */
const USERNAME = /^@?[A-Za-z]\w{3,31}$/;
const isValid = (username: string) => !username.trim() || USERNAME.test(username.trim());

/** The Telegram accounts that the bot tags when a server goes down. */
export function TelegramUsernames({ workspaceId }: { workspaceId: string }) {
   const t = useTranslations('settings');
   const tCommon = useTranslations('common');
   const queryClient = useQueryClient();
   const queryKey = telegramMemberKeys.list(workspaceId);
   const { data, error, isPending, refetch } = useQuery({
      queryKey,
      queryFn: () => telegramMembersService.list(workspaceId),
   });
   /** Only what has been typed since the last save. */
   const [edits, setEdits] = useState<Record<string, string>>({});
   const [showsProblems, setShowsProblems] = useState(false);
   const save = useMutation({
      mutationFn: () =>
         telegramMembersService.save(
            workspaceId,
            Object.entries(edits).map(([memberId, username]) => ({
               memberId,
               username: username.trim().replace(/^@/, ''),
            }))
         ),
      onSuccess: (saved) => {
         queryClient.setQueryData(queryKey, saved);
         setEdits({});
         toast.success(t('telegramUsernamesSaved'));
      },
      onError: (saveError: Error) =>
         toast.error(saveError.message || t('couldNotSaveTelegramUsernames')),
   });

   const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      const canSave = Object.values(edits).every(isValid);
      setShowsProblems(!canSave);
      if (canSave) save.mutate();
   };

   return (
      <SettingsSection
         title={t('telegramUsernames')}
         description={t('telegramUsernamesDescription')}
      >
         {isPending && <Skeleton className="h-24 w-full" />}
         {error && !data && (
            <QueryErrorState
               compact
               subject={t('telegramUsernamesSubject')}
               error={error}
               onRetry={() => void refetch()}
            />
         )}
         {data && (
            <form onSubmit={handleSubmit} className="flex flex-col items-start gap-3">
               <div className="w-full divide-y divide-border/60 rounded-lg border">
                  {data.members.map(({ id, name, email, username }) => {
                     const hasProblem = showsProblems && !isValid(edits[id] ?? '');
                     return (
                        <div
                           key={id}
                           className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[1fr_1fr] sm:items-center"
                        >
                           <span className="min-w-0">
                              <span className="block font-medium break-words">{name}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                 {email}
                              </span>
                           </span>
                           <div className="min-w-0 space-y-1">
                              <Input
                                 aria-label={t('telegramUsernameForName', { name })}
                                 value={edits[id] ?? (username && `@${username}`)}
                                 onChange={(event) =>
                                    setEdits({ ...edits, [id]: event.target.value })
                                 }
                                 placeholder={t('telegramUsernamePlaceholder')}
                                 autoComplete="off"
                                 spellCheck={false}
                                 maxLength={40}
                                 aria-invalid={hasProblem}
                                 aria-describedby={
                                    hasProblem ? `telegram-problem-${id}` : undefined
                                 }
                                 disabled={save.isPending}
                              />
                              {hasProblem && (
                                 <p
                                    id={`telegram-problem-${id}`}
                                    role="alert"
                                    className="text-xs text-destructive-foreground"
                                 >
                                    {t('telegramUsernameInvalid')}
                                 </p>
                              )}
                           </div>
                        </div>
                     );
                  })}
               </div>
               <Button type="submit" disabled={save.isPending || Object.keys(edits).length === 0}>
                  {save.isPending && <Loader2 className="size-3.5 animate-spin" />}
                  {tCommon('save')}
               </Button>
            </form>
         )}
      </SettingsSection>
   );
}
