import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { registerJsonTool, ToolContext } from './tool-registration.util';

interface MonitorList {
  items: { url: string | null }[];
}

/** A monitored address may hold a token; the host is enough to tell the servers apart. */
function withoutUrls<T extends MonitorList>(list: T) {
  return { ...list, items: list.items.map(({ url: _url, ...item }) => item) };
}

export function registerUptimeTools(server: McpServer, ctx: ToolContext): void {
  registerJsonTool(
    server,
    ctx,
    'uptime_list',
    {
      description:
        'GET /monitors — list every project of a workspace with the status, uptime and latest outages of its servers.',
      inputSchema: { workspaceId: z.string().describe('Workspace id or slug') },
    },
    async (args, client) =>
      (await client.get<MonitorList[]>('/monitors', args)).map(withoutUrls),
  );

  registerJsonTool(
    server,
    ctx,
    'uptime_get_project',
    {
      description:
        'GET /projects/:id/monitors — get the status, uptime and latest outages of the servers of one project.',
      inputSchema: { id: z.string().describe('Project id') },
    },
    async (args, client) =>
      withoutUrls(
        await client.get<MonitorList>(
          `/projects/${encodeURIComponent(args.id)}/monitors`,
        ),
      ),
  );
}
