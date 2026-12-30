import type { MessageKey } from '@/i18n/types';
import { MCP_URL } from './create-api-key-dialog';

interface ClientStep {
   textKey: MessageKey<'settings'>;
   code?: string;
}

interface McpClientGuide {
   id: string;
   name: string;
   steps: ClientStep[];
}

/** Stands in for the member's own key; the guide never shows a real one. */
const KEY_PLACEHOLDER = 'circle_YOUR_KEY';

const json = (value: unknown) => JSON.stringify(value, null, 2);

export const MCP_CLIENT_GUIDES: McpClientGuide[] = [
   {
      id: 'claude-code',
      name: 'Claude Code',
      steps: [
         {
            textKey: 'mcpClaudeAdd',
            code: `claude mcp add --scope user --transport http circle ${MCP_URL} \\\n  --header "Authorization: Bearer ${KEY_PLACEHOLDER}"`,
         },
         {
            textKey: 'mcpClaudeCheck',
            code: 'claude mcp list',
         },
         { textKey: 'mcpClaudeRestart' },
      ],
   },
   {
      id: 'cursor',
      name: 'Cursor',
      steps: [
         {
            textKey: 'mcpCursorAdd',
            code: json({
               mcpServers: {
                  circle: {
                     url: MCP_URL,
                     headers: { Authorization: `Bearer ${KEY_PLACEHOLDER}` },
                  },
               },
            }),
         },
         { textKey: 'mcpCursorCheck' },
      ],
   },
   {
      id: 'vscode',
      name: 'VS Code',
      steps: [
         {
            textKey: 'mcpVscodeAdd',
            code: json({
               inputs: [
                  {
                     type: 'promptString',
                     id: 'circle-api-key',
                     description: 'Circle API key',
                     password: true,
                  },
               ],
               servers: {
                  circle: {
                     type: 'http',
                     url: MCP_URL,
                     headers: { Authorization: 'Bearer ${input:circle-api-key}' },
                  },
               },
            }),
         },
         {
            textKey: 'mcpVscodeStart',
         },
      ],
   },
   {
      id: 'codex',
      name: 'Codex',
      steps: [
         {
            textKey: 'mcpCodexAdd',
            code: `[mcp_servers.circle]\nurl = "${MCP_URL}"\nbearer_token_env_var = "CIRCLE_API_KEY"`,
         },
         {
            textKey: 'mcpCodexKey',
            code: `export CIRCLE_API_KEY="${KEY_PLACEHOLDER}"`,
         },
      ],
   },
];

export const EXAMPLE_PROMPTS = [
   'mcpPromptList',
   'mcpPromptCreate',
   'mcpPromptSummarize',
   'mcpPromptComment',
] as const;

export const TOOL_GROUPS = [
   { nameKey: 'mcpToolsIssues', descriptionKey: 'mcpToolsIssuesDescription' },
   { nameKey: 'mcpToolsProjects', descriptionKey: 'mcpToolsProjectsDescription' },
   { nameKey: 'mcpToolsCycles', descriptionKey: 'mcpToolsCyclesDescription' },
   { nameKey: 'mcpToolsInitiatives', descriptionKey: 'mcpToolsInitiativesDescription' },
   { nameKey: 'mcpToolsLabelsAndViews', descriptionKey: 'mcpToolsLabelsAndViewsDescription' },
   { nameKey: 'mcpToolsTeamsAndMembers', descriptionKey: 'mcpToolsTeamsAndMembersDescription' },
   { nameKey: 'mcpToolsCosts', descriptionKey: 'mcpToolsCostsDescription' },
   { nameKey: 'mcpToolsTargets', descriptionKey: 'mcpToolsTargetsDescription' },
   { nameKey: 'mcpToolsDocuments', descriptionKey: 'mcpToolsDocumentsDescription' },
   { nameKey: 'mcpToolsUptime', descriptionKey: 'mcpToolsUptimeDescription' },
   { nameKey: 'mcpToolsWorkspaces', descriptionKey: 'mcpToolsWorkspacesDescription' },
] as const;

export const TROUBLESHOOTING = [
   { problemKey: 'mcpProblemUnauthorized', fixKey: 'mcpFixUnauthorized' },
   { problemKey: 'mcpProblemNoTools', fixKey: 'mcpFixNoTools' },
   { problemKey: 'mcpProblemMissingWorkspace', fixKey: 'mcpFixMissingWorkspace' },
   { problemKey: 'mcpProblemOAuth', fixKey: 'mcpFixOAuth' },
] as const;
