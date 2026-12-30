import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { AGENT_CONFIG_LIMITS, type LarkAgentConfig } from '@/services/lark-agent-config.service';
import { useTranslations } from 'use-intl';
import { SettingsCard, SettingsRow, SettingsSection } from '../shared';
import { FieldError } from './field-error';
import type { SectionProps } from './section-props';

export function TopicSection({
   config,
   onChange,
   showErrors,
}: SectionProps & { showErrors: boolean }) {
   const t = useTranslations('larkAgentConfig');
   const { topic } = config;
   const change = (changes: Partial<LarkAgentConfig['topic']>) =>
      onChange({ topic: { ...topic, ...changes } });
   const scopeInvalid = showErrors && topic.enabled && !topic.scope.trim();
   const refusalInvalid = showErrors && topic.enabled && !topic.refusal.trim();

   return (
      <SettingsSection title={t('topic')}>
         <SettingsCard>
            <SettingsRow
               title={t('topicEnabled')}
               description={t('topicDescription')}
               trailing={
                  <Switch
                     aria-label={t('topicEnabled')}
                     checked={topic.enabled}
                     onCheckedChange={(enabled) => change({ enabled })}
                  />
               }
            />
         </SettingsCard>
         {topic.enabled && (
            <>
               <div>
                  <Label htmlFor="lark-agent-scope">{t('topicScope')}</Label>
                  <Textarea
                     id="lark-agent-scope"
                     className="mt-1"
                     aria-invalid={scopeInvalid}
                     aria-describedby={scopeInvalid ? 'lark-agent-scope-error' : undefined}
                     value={topic.scope}
                     maxLength={AGENT_CONFIG_LIMITS.topicScope}
                     placeholder={t('topicScopePlaceholder')}
                     onChange={(event) => change({ scope: event.target.value })}
                  />
                  {scopeInvalid && (
                     <FieldError id="lark-agent-scope-error">{t('topicScopeRequired')}</FieldError>
                  )}
               </div>
               <div>
                  <Label htmlFor="lark-agent-refusal">{t('topicRefusal')}</Label>
                  <Input
                     id="lark-agent-refusal"
                     className="mt-1"
                     aria-invalid={refusalInvalid}
                     aria-describedby={refusalInvalid ? 'lark-agent-refusal-error' : undefined}
                     value={topic.refusal}
                     maxLength={AGENT_CONFIG_LIMITS.topicRefusal}
                     placeholder={t('topicRefusalPlaceholder')}
                     onChange={(event) => change({ refusal: event.target.value })}
                  />
                  {refusalInvalid && (
                     <FieldError id="lark-agent-refusal-error">
                        {t('topicRefusalRequired')}
                     </FieldError>
                  )}
               </div>
            </>
         )}
      </SettingsSection>
   );
}
