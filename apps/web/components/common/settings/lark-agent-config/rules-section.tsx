import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { AGENT_CONFIG_LIMITS, type AgentRule } from '@/services/lark-agent-config.service';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { SettingsSection } from '../shared';
import { FieldError } from './field-error';
import type { SectionProps } from './section-props';

export function RulesSection({
   config,
   onChange,
   showErrors,
}: SectionProps & { showErrors: boolean }) {
   const t = useTranslations('larkAgentConfig');
   const { rules } = config;
   const change = (id: string, changes: Partial<AgentRule>) =>
      onChange({ rules: rules.map((rule) => (rule.id === id ? { ...rule, ...changes } : rule)) });

   return (
      <SettingsSection title={t('rules')} description={t('rulesDescription')}>
         {rules.length > 0 && (
            <ul className="flex flex-col gap-2">
               {rules.map((rule, index) => {
                  const number = index + 1;
                  const invalid = showErrors && !rule.text.trim();
                  const errorId = `lark-agent-rule-${rule.id}-error`;
                  return (
                     <li key={rule.id}>
                        <div className="flex items-center gap-2">
                           <Switch
                              aria-label={t('ruleEnabled', { number })}
                              checked={rule.enabled}
                              onCheckedChange={(enabled) => change(rule.id, { enabled })}
                           />
                           <Input
                              aria-label={t('ruleText', { number })}
                              aria-invalid={invalid}
                              aria-describedby={invalid ? errorId : undefined}
                              value={rule.text}
                              maxLength={AGENT_CONFIG_LIMITS.ruleText}
                              placeholder={t('rulePlaceholder')}
                              onChange={(event) => change(rule.id, { text: event.target.value })}
                           />
                           <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t('removeRule', { number })}
                              onClick={() =>
                                 onChange({ rules: rules.filter(({ id }) => id !== rule.id) })
                              }
                           >
                              <Trash2 className="size-4" />
                           </Button>
                        </div>
                        {invalid && <FieldError id={errorId}>{t('fillOrRemove')}</FieldError>}
                     </li>
                  );
               })}
            </ul>
         )}
         <div>
            <Button
               type="button"
               variant="outline"
               size="sm"
               disabled={rules.length >= AGENT_CONFIG_LIMITS.rules}
               onClick={() =>
                  onChange({
                     rules: [...rules, { id: crypto.randomUUID(), text: '', enabled: true }],
                  })
               }
            >
               <Plus className="size-4" />
               {t('addRule')}
            </Button>
         </div>
      </SettingsSection>
   );
}
