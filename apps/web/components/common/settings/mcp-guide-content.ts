import { MCP_URL } from './create-api-key-dialog';

interface ClientStep {
   text: string;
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
            text: 'Run this command in a terminal. --scope user makes it available in every folder.',
            code: `claude mcp add --scope user --transport http circle ${MCP_URL} \\\n  --header "Authorization: Bearer ${KEY_PLACEHOLDER}"`,
         },
         {
            text: 'Check the connection. The circle line should say Connected.',
            code: 'claude mcp list',
         },
         { text: 'Restart Claude Code to load the new tools.' },
      ],
   },
   {
      id: 'cursor',
      name: 'Cursor',
      steps: [
         {
            text: 'Add this to ~/.cursor/mcp.json. If the file already lists other servers, add only the circle entry to mcpServers.',
            code: json({
               mcpServers: {
                  circle: {
                     url: MCP_URL,
                     headers: { Authorization: `Bearer ${KEY_PLACEHOLDER}` },
                  },
               },
            }),
         },
         { text: 'Open MCP in Cursor Settings and check that circle is enabled.' },
      ],
   },
   {
      id: 'vscode',
      name: 'VS Code',
      steps: [
         {
            text: 'Create .vscode/mcp.json in your project. The file contains no key, so it is safe to commit.',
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
            text: 'Start the circle server. VS Code asks for the key the first time and stores it securely.',
         },
      ],
   },
   {
      id: 'codex',
      name: 'Codex',
      steps: [
         {
            text: 'Add this to ~/.codex/config.toml.',
            code: `[mcp_servers.circle]\nurl = "${MCP_URL}"\nbearer_token_env_var = "CIRCLE_API_KEY"`,
         },
         {
            text: 'Set the key as an environment variable before you open Codex.',
            code: `export CIRCLE_API_KEY="${KEY_PLACEHOLDER}"`,
         },
      ],
   },
];

export const EXAMPLE_PROMPTS = [
   'List the projects in Circle and the status of each one.',
   'Create a high-priority issue "Fix login error" for the Engineering team.',
   'Summarize the unfinished issues in the Website project.',
   'Comment on issue ENG-12: fixed, waiting for review.',
];

export const TOOL_GROUPS = [
   { name: 'Issues', description: 'View, create, edit, delete, restore, comment, link' },
   { name: 'Projects', description: 'View, create, edit, delete, members, updates, milestones' },
   { name: 'Cycles', description: 'View, create, edit, delete, start, history' },
   { name: 'Initiatives', description: 'View, create, edit, delete, updates' },
   { name: 'Labels and views', description: 'View, create, edit, delete' },
   { name: 'Teams and members', description: 'View, create, edit, manage members, delete teams' },
   { name: 'Workspaces', description: 'View, create, join, create invite codes' },
];

export const TROUBLESHOOTING = [
   {
      problem: 'Error 401 or “A valid Circle API key is required”',
      fix: 'The key is wrong, missing or revoked. Check that the header has the word Bearer, one space, then the key. If it still fails, create a new key.',
   },
   {
      problem: 'Connected, but no Circle tools appear',
      fix: 'Close and reopen the app. In Claude Code, type /mcp to see the status.',
   },
   {
      problem: 'A workspace or project is missing',
      fix: 'The AI sees only what your account can see. Check on the web that you have joined that workspace.',
   },
   {
      problem: 'The app asks you to sign in with OAuth',
      fix: 'Circle supports API keys only. Use an app that lets you set the Authorization header.',
   },
];
