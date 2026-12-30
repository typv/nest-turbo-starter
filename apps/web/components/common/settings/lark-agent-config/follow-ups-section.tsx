import { Button } from '@/components/ui/button';
import {
   Select,
   SelectContent,
   SelectGroup,
   SelectItem,
   SelectLabel,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { AGENT_CONFIG_LIMITS, type AgentFollowUp } from '@/services/lark-agent-config.service';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { SettingsCard, SettingsSection } from '../shared';
import { FieldError } from './field-error';
import type { ToolSectionProps } from './section-props';
import { useToolNames } from './use-tool-names';

const DEFAULT_TOOL = 'issue_create';

export function FollowUpsSection({
   config,
   onChange,
   tools,
   showErrors,
}: ToolSectionProps & { showErrors: boolean }) {
   const t = useTranslations('larkAgentConfig');
   const names = useToolNames();
   const { followUps } = config;
   const changes = tools.filter(({ access }) => access !== 'read');
   const areas = [...new Set(changes.map(({ area }) => area))];
   const change = (id: string, values: Partial<AgentFollowUp>) =>
      onChange({
         followUps: followUps.map((entry) => (entry.id === id ? { ...entry, ...values } : entry)),
      });

   return (
      <SettingsSection title={t('followUps')} description={t('followUpsDescription')}>
         {followUps.length > 0 && (
            <SettingsCard>
               {followUps.map((entry, index) => {
                  const number = index + 1;
                  const invalid = showErrors && !entry.instruction.trim();
                  const errorId = `lark-agent-follow-up-${entry.id}-error`;
                  return (
                     <div key={entry.id} className="flex flex-col gap-2 px-4 py-3">
                        <div className="flex items-center gap-2">
                           <Switch
                              aria-label={t('followUpEnabled', { number })}
                              checked={entry.enabled}
                              onCheckedChange={(enabled) => change(entry.id, { enabled })}
                           />
                           <span className="shrink-0 text-sm">{t('after')}</span>
                           <Select
                              value={entry.tool}
                              onValueChange={(tool) => change(entry.id, { tool })}
                           >
                              <SelectTrigger
                                 className="h-8 min-w-0 flex-1"
                                 aria-label={t('followUpTool', { number })}
                              >
                                 <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                 {areas.map((area) => (
                                    <SelectGroup key={area}>
                                       <SelectLabel>{names.area(area)}</SelectLabel>
                                       {changes
                                          .filter((tool) => tool.area === area)
                                          .map(({ key }) => (
                                             <SelectItem key={key} value={key}>
                                                {names.tool(key)}
                                             </SelectItem>
                                          ))}
                                    </SelectGroup>
                                 ))}
                              </SelectContent>
                           </Select>
                           <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t('removeFollowUp', { number })}
                              onClick={() =>
                                 onChange({
                                    followUps: followUps.filter(({ id }) => id !== entry.id),
                                 })
                              }
                           >
                              <Trash2 className="size-4" />
                           </Button>
                        </div>
                        <div>
                           <Textarea
                              aria-label={t('followUpInstruction', { number })}
                              aria-invalid={invalid}
                              aria-describedby={invalid ? errorId : undefined}
                              value={entry.instruction}
                              maxLength={AGENT_CONFIG_LIMITS.followUpInstruction}
                              placeholder={t('followUpPlaceholder')}
                              onChange={(event) =>
                                 change(entry.id, { instruction: event.target.value })
                              }
                           />
                           {invalid && <FieldError id={errorId}>{t('fillOrRemove')}</FieldError>}
                        </div>
                     </div>
                  );
               })}
            </SettingsCard>
         )}
         <div>
            <Button
               type="button"
               variant="outline"
               size="sm"
               disabled={followUps.length >= AGENT_CONFIG_LIMITS.followUps}
               onClick={() =>
                  onChange({
                     followUps: [
                        ...followUps,
                        {
                           id: crypto.randomUUID(),
                           tool: DEFAULT_TOOL,
                           instruction: '',
                           enabled: true,
                        },
                     ],
                  })
               }
            >
               <Plus className="size-4" />
               {t('addFollowUp')}
            </Button>
         </div>
      </SettingsSection>
   );
}
