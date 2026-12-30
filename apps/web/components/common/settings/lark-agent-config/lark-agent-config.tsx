'use client';

import { Button } from '@/components/ui/button';
import {
   useLarkAgentConfig,
   useSaveLarkAgentConfig,
} from '@/hooks/queries/use-lark-agent-config-query';
import type { LarkAgentConfig as Config } from '@/services/lark-agent-config.service';
import { type FormEvent, useState } from 'react';
import { useTranslations } from 'use-intl';
import { SettingsSection } from '../shared';
import { FollowUpsSection } from './follow-ups-section';
import { InstructionsSection } from './instructions-section';
import { RequiredFieldsSection } from './required-fields-section';
import { RulesSection } from './rules-section';
import { ToolAccessSection } from './tool-access-section';
import { TopicSection } from './topic-section';

/** How the AI assistant of the workspace's Lark group behaves; saved apart from the Lark app. */
export function LarkAgentConfig({
   workspaceId,
   agentEnabled,
}: {
   workspaceId: string;
   agentEnabled: boolean;
}) {
   const t = useTranslations('larkAgentConfig');
   const tCommon = useTranslations('common');
   const query = useLarkAgentConfig(workspaceId);
   const save = useSaveLarkAgentConfig(workspaceId);
   // Only while something is unsaved, so that a refetch never replaces what is being typed.
   const [draft, setDraft] = useState<Config | null>(null);
   const [showErrors, setShowErrors] = useState(false);

   if (query.isPending) {
      return (
         <SettingsSection title={t('title')}>
            <p className="text-sm text-muted-foreground">{t('loading')}</p>
         </SettingsSection>
      );
   }
   if (!query.data) {
      return (
         <SettingsSection title={t('title')}>
            <p role="alert" className="text-sm text-destructive">
               {t('couldNotLoad')}
            </p>
            <div>
               <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={query.isFetching}
                  onClick={() => void query.refetch()}
               >
                  {tCommon('retry')}
               </Button>
            </div>
         </SettingsSection>
      );
   }

   const { tools, baseInstructions } = query.data;
   const config = draft ?? query.data.config;
   const onChange = (changes: Partial<Config>) => {
      save.reset();
      setDraft({ ...config, ...changes });
   };
   const section = { config, onChange };

   function handleSubmit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const complete = isComplete(config);
      setShowErrors(!complete);
      if (complete) save.mutate(config, { onSuccess: () => setDraft(null) });
   }

   return (
      <form onSubmit={handleSubmit} className="border-t pt-10">
         <h2 className="text-lg font-medium">{t('title')}</h2>
         <p className="mt-1 text-sm text-muted-foreground">{t('description')}</p>
         {!agentEnabled && (
            <p className="mt-3 rounded-lg border bg-muted/40 px-4 py-3 text-sm">{t('agentOff')}</p>
         )}
         <fieldset disabled={save.isPending} className="mt-8 flex min-w-0 flex-col gap-8">
            <InstructionsSection {...section} baseInstructions={baseInstructions} />
            <RulesSection {...section} showErrors={showErrors} />
            <TopicSection {...section} showErrors={showErrors} />
            <ToolAccessSection {...section} tools={tools} />
            <RequiredFieldsSection {...section} tools={tools} />
            <FollowUpsSection {...section} tools={tools} showErrors={showErrors} />
            {showErrors && !isComplete(config) && (
               <p role="alert" className="text-sm text-destructive">
                  {t('incomplete')}
               </p>
            )}
            {save.isError && (
               <p role="alert" className="text-sm text-destructive">
                  {save.error.message || t('couldNotSave')}
               </p>
            )}
            {save.isSuccess && (
               <p role="status" className="text-sm text-emerald-600">
                  {t('saved')}
               </p>
            )}
            <div>
               <Button type="submit" disabled={!draft || save.isPending}>
                  {save.isPending ? t('saving') : t('save')}
               </Button>
            </div>
         </fieldset>
      </form>
   );
}

/** The API refuses entries without text, and a topic limit without its two texts. */
function isComplete({ rules, topic, followUps }: Config): boolean {
   return (
      rules.every(({ text }) => text.trim()) &&
      followUps.every(({ instruction }) => instruction.trim()) &&
      (!topic.enabled || Boolean(topic.scope.trim() && topic.refusal.trim()))
   );
}
