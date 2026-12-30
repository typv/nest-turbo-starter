import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useTranslations } from 'use-intl';
import { SettingsCard, SettingsSection } from '../shared';
import type { ToolSectionProps } from './section-props';
import { useToolNames } from './use-tool-names';

export function RequiredFieldsSection({ config, onChange, tools }: ToolSectionProps) {
   const t = useTranslations('larkAgentConfig');
   const names = useToolNames();
   const { requiredFields } = config;

   const toggle = (key: string, field: string, required: boolean) => {
      const others = (requiredFields[key] ?? []).filter((name) => name !== field);
      onChange({
         requiredFields: { ...requiredFields, [key]: required ? [...others, field] : others },
      });
   };

   return (
      <SettingsSection title={t('requiredFields')} description={t('requiredFieldsDescription')}>
         <SettingsCard>
            {tools
               .filter(({ fields }) => fields.length > 0)
               .map(({ key, fields }) => (
                  <fieldset key={key} className="px-4 py-3">
                     <legend className="float-left mb-2 w-full text-sm font-medium">
                        {names.tool(key)}
                     </legend>
                     <div className="clear-both flex flex-wrap gap-x-5 gap-y-2">
                        {fields.map((field) => {
                           const id = `lark-agent-required-${key}-${field}`;
                           return (
                              <div key={field} className="flex items-center gap-2">
                                 <Checkbox
                                    id={id}
                                    checked={requiredFields[key]?.includes(field) ?? false}
                                    onCheckedChange={(checked) =>
                                       toggle(key, field, checked === true)
                                    }
                                 />
                                 <Label htmlFor={id} className="font-normal">
                                    {names.field(field)}
                                 </Label>
                              </div>
                           );
                        })}
                     </div>
                  </fieldset>
               ))}
         </SettingsCard>
      </SettingsSection>
   );
}
