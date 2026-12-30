import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AGENT_CONFIG_LIMITS } from '@/services/lark-agent-config.service';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { SettingsSection } from '../shared';
import type { SectionProps } from './section-props';

export function InstructionsSection({
   config,
   onChange,
   baseInstructions,
}: SectionProps & { baseInstructions: string }) {
   const t = useTranslations('larkAgentConfig');
   return (
      <SettingsSection title={t('instructions')} description={t('instructionsDescription')}>
         <div>
            <Label htmlFor="lark-agent-instructions">{t('instructionsLabel')}</Label>
            <Textarea
               id="lark-agent-instructions"
               className="mt-1 min-h-32"
               value={config.instructions}
               maxLength={AGENT_CONFIG_LIMITS.instructions}
               placeholder={t('instructionsPlaceholder')}
               onChange={(event) => onChange({ instructions: event.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1 text-right">
               {t('characters', {
                  count: config.instructions.length,
                  limit: AGENT_CONFIG_LIMITS.instructions,
               })}
            </p>
         </div>
         <Collapsible>
            <CollapsibleTrigger asChild>
               <Button type="button" variant="ghost" size="sm" className="group -ml-2">
                  <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />
                  {t('showBaseInstructions')}
               </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
               <p className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
                  {baseInstructions}
               </p>
            </CollapsibleContent>
         </Collapsible>
      </SettingsSection>
   );
}
