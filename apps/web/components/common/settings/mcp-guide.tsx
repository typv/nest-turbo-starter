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

function CodeBlock({ code }: { code: string }) {
   return (
      <div className="flex items-start gap-2 rounded-lg border bg-muted/40 p-2 pl-3">
         <pre className="min-w-0 flex-1 overflow-x-auto py-2 font-mono text-xs leading-relaxed">
            {code}
         </pre>
         <CopyButton label="code" value={code} />
      </div>
   );
}

export default function McpGuide() {
   const { orgId } = useParams<{ orgId: string }>();

   return (
      <SettingsShell
         title="MCP setup guide"
         description="Connect Claude Code, Cursor and other AI apps to view and update Circle in plain language."
      >
         <SettingsSection
            title="1. Create an API key"
            description="Each person creates their own keys, one per device or app. A key is shown only once."
            action={
               <Button size="xs" asChild>
                  <Link href={ROUTES.WORKSPACE.SETTINGS_SECURITY(orgId)}>Create a key</Link>
               </Button>
            }
         >
            <CopyField label="MCP server URL" value={MCP_URL} />
         </SettingsSection>

         <SettingsSection
            title="2. Connect your app"
            description="Replace circle_YOUR_KEY with the key you just created."
         >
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
                           <li key={step.text} className="space-y-2">
                              <p>{step.text}</p>
                              {step.code && <CodeBlock code={step.code} />}
                           </li>
                        ))}
                     </ol>
                  </TabsContent>
               ))}
            </Tabs>
         </SettingsSection>

         <SettingsSection title="3. Try a prompt">
            <SettingsCard>
               {EXAMPLE_PROMPTS.map((prompt) => (
                  <SettingsRow
                     key={prompt}
                     title={prompt}
                     trailing={<CopyButton label={prompt} value={prompt} />}
                  />
               ))}
            </SettingsCard>
         </SettingsSection>

         <SettingsSection title="What the AI can do">
            <SettingsCard>
               {TOOL_GROUPS.map((group) => (
                  <SettingsRow
                     key={group.name}
                     title={group.name}
                     description={group.description}
                  />
               ))}
            </SettingsCard>
         </SettingsSection>

         <SettingsSection title="Permissions and security">
            <ul className="list-disc space-y-2 pl-5 text-sm">
               <li>
                  A key has all the permissions of your account, including deleting data. Protect it
                  like a password.
               </li>
               <li>Do not send keys in chat or commit files that contain them.</li>
               <li>
                  Read each request carefully before you let the AI delete or edit many items at
                  once.
               </li>
               <li>
                  Keys do not expire. If a key leaks or you change devices, select Revoke in{' '}
                  <Link
                     href={ROUTES.WORKSPACE.SETTINGS_SECURITY(orgId)}
                     className="underline underline-offset-4"
                  >
                     Security & access
                  </Link>
                  . The key stops working immediately.
               </li>
            </ul>
         </SettingsSection>

         <SettingsSection title="Troubleshooting">
            <SettingsCard>
               {TROUBLESHOOTING.map((item) => (
                  <SettingsRow key={item.problem} title={item.problem} description={item.fix} />
               ))}
            </SettingsCard>
         </SettingsSection>
      </SettingsShell>
   );
}
