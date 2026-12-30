import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import type { AgentAccess, AgentTool } from '@/services/lark-agent-config.service';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { SettingsCard, SettingsRow, SettingsSection } from '../shared';
import type { ToolSectionProps } from './section-props';
import { useToolNames } from './use-tool-names';

const ACCESS_LABELS = {
   allow: 'accessAllow',
   confirm: 'accessConfirm',
   deny: 'accessDeny',
} as const satisfies Record<AgentAccess, string>;

export function ToolAccessSection({ config, onChange, tools }: ToolSectionProps) {
   const t = useTranslations('larkAgentConfig');
   const names = useToolNames();
   const { toolAccess } = config;
   const areas = [...new Set(tools.map(({ area }) => area))];
   const accessOf = ({ key, choices }: AgentTool) => toolAccess[key] ?? choices[0];

   return (
      <SettingsSection title={t('toolAccess')} description={t('toolAccessDescription')}>
         <SettingsCard>
            {areas.map((area) => {
               const areaTools = tools.filter((tool) => tool.area === area);
               const changed = areaTools.filter((tool) => accessOf(tool) !== tool.choices[0]);
               return (
                  <Collapsible key={area}>
                     <CollapsibleTrigger className="group flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium outline-none hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50">
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
                        <span className="flex-1">{names.area(area)}</span>
                        {changed.length > 0 && (
                           <Badge variant="secondary">
                              {t('changedCount', { count: changed.length })}
                           </Badge>
                        )}
                     </CollapsibleTrigger>
                     <CollapsibleContent className="divide-y divide-border/60 border-t">
                        {areaTools.map((tool) => (
                           <SettingsRow
                              key={tool.key}
                              title={names.tool(tool.key)}
                              trailing={
                                 <Select
                                    value={accessOf(tool)}
                                    onValueChange={(access: AgentAccess) =>
                                       onChange({
                                          toolAccess: { ...toolAccess, [tool.key]: access },
                                       })
                                    }
                                 >
                                    <SelectTrigger
                                       className="h-8 w-36"
                                       aria-label={names.tool(tool.key)}
                                    >
                                       <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                       {tool.choices.map((choice) => (
                                          <SelectItem key={choice} value={choice}>
                                             {t(ACCESS_LABELS[choice])}
                                          </SelectItem>
                                       ))}
                                    </SelectContent>
                                 </Select>
                              }
                           />
                        ))}
                     </CollapsibleContent>
                  </Collapsible>
               );
            })}
         </SettingsCard>
      </SettingsSection>
   );
}
