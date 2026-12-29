'use client';

import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ROUTES } from '@/constants/routes';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { CopyButton, CopyField } from './copy-field';
import { MCP_URL } from './create-api-key-dialog';
import {
   EXAMPLE_PROMPTS,
   MCP_CLIENT_GUIDES,
   TOOL_GROUPS,
   TROUBLESHOOTING,
} from './mcp-guide-content';
import { SettingsCard, SettingsRow, SettingsSection, SettingsShell } from './shared';
import { useTranslations } from 'use-intl';

function CodeBlock({ code }: { code: string }) {
   const t = useTranslations('settings');
   return (
      <div className="flex items-start gap-2 rounded-lg border bg-muted/40 p-2 pl-3">
         <pre className="min-w-0 flex-1 overflow-x-auto py-2 font-mono text-xs leading-relaxed">
            {code}
         </pre>
         <CopyButton label={t('mcpCodeLabel')} value={code} />
      </div>
   );
}

export default function McpGuide() {
   const t = useTranslations('settings');
   const { orgId } = useParams<{ orgId: string }>();

   return (
      <SettingsShell title={t('mcpSetupGuide')} description={t('mcpGuideDescription')}>
         <SettingsSection
            title={t('mcpStepCreateKey')}
            description={t('mcpStepCreateKeyDescription')}
            action={
               <Button size="xs" asChild>
                  <Link href={ROUTES.WORKSPACE.SETTINGS_SECURITY(orgId)}>{t('mcpCreateKey')}</Link>
               </Button>
            }
         >
            <CopyField label={t('mcpServerUrl')} value={MCP_URL} />
         </SettingsSection>

         <SettingsSection title={t('mcpStepConnect')} description={t('mcpStepConnectDescription')}>
            <Tabs defaultValue={MCP_CLIENT_GUIDES[0].id} className="gap-4">
               <TabsList className="max-w-full justify-start overflow-x-auto">
                  {MCP_CLIENT_GUIDES.map((client) => (
                     <TabsTrigger key={client.id} value={client.id}>
                        {client.name}
                     </TabsTrigger>
                  ))}
               </TabsList>
               {MCP_CLIENT_GUIDES.map((client) => (
                  <TabsContent key={client.id} value={client.id} className="min-w-0">
                     <ol className="list-decimal space-y-4 pl-5 text-sm">
                        {client.steps.map((step) => (
                           <li key={step.textKey} className="space-y-2">
                              <p>{t(step.textKey)}</p>
                              {step.code && <CodeBlock code={step.code} />}
                           </li>
                        ))}
                     </ol>
                  </TabsContent>
               ))}
            </Tabs>
         </SettingsSection>

         <SettingsSection title={t('mcpStepPrompt')}>
            <SettingsCard>
               {EXAMPLE_PROMPTS.map((prompt) => (
                  <SettingsRow
                     key={prompt}
                     title={t(prompt)}
                     trailing={<CopyButton label={t(prompt)} value={t(prompt)} />}
                  />
               ))}
            </SettingsCard>
         </SettingsSection>

         <SettingsSection title={t('mcpCapabilities')}>
            <SettingsCard>
               {TOOL_GROUPS.map((group) => (
                  <SettingsRow
                     key={group.nameKey}
                     title={t(group.nameKey)}
                     description={t(group.descriptionKey)}
                  />
               ))}
            </SettingsCard>
         </SettingsSection>

         <SettingsSection title={t('mcpSecurity')}>
            <ul className="list-disc space-y-2 pl-5 text-sm">
               <li>{t('mcpSecurityScope')}</li>
               <li>{t('mcpSecurityShare')}</li>
               <li>{t('mcpSecurityReview')}</li>
               <li>
                  {t.rich('mcpSecurityRevoke', {
                     link: (chunks) => (
                        <Link
                           href={ROUTES.WORKSPACE.SETTINGS_SECURITY(orgId)}
                           className="underline underline-offset-4"
                        >
                           {chunks}
                        </Link>
                     ),
                  })}
               </li>
            </ul>
         </SettingsSection>

         <SettingsSection title={t('mcpTroubleshooting')}>
            <SettingsCard>
               {TROUBLESHOOTING.map((item) => (
                  <SettingsRow
                     key={item.problemKey}
                     title={t(item.problemKey)}
                     description={t(item.fixKey)}
                  />
               ))}
            </SettingsCard>
         </SettingsSection>
      </SettingsShell>
   );
}
