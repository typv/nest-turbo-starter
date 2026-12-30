import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { registerJsonTool, ToolContext } from './tool-registration.util';

const targetId = z.string().describe('Target id');
const targetValue = z.number().int().positive().describe('Whole number, in the unit');
const dueDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional();

export function registerTargetTools(server: McpServer, ctx: ToolContext): void {
  registerJsonTool(
    server,
    ctx,
    'target_list',
    {
      description:
        'GET /targets — list the running targets of a workspace with what has been achieved, or the archived ones.',
      inputSchema: {
        workspaceId: z.string().describe('Workspace id or slug'),
        archived: z.boolean().optional().describe('Default false'),
      },
    },
    (args, client) => client.get('/targets', args),
  );

  registerJsonTool(
    server,
    ctx,
    'target_list_entries',
    {
      description:
        'GET /targets/:id/entries — list the latest 100 progress entries of a target, newest first.',
      inputSchema: { id: targetId },
    },
    (args, client) => client.get(`/targets/${encodeURIComponent(args.id)}/entries`),
  );

  registerJsonTool(
    server,
    ctx,
    'target_create',
    {
      description: 'POST /targets — create a workspace target (admins only).',
      inputSchema: {
        workspaceId: z.string().describe('Workspace id or slug'),
        label: z.string().max(80).describe('Name of the target'),
        unit: z.string().max(24).describe('What is counted, such as "VND" or "users"'),
        targetValue,
        dueDate: dueDate.describe('YYYY-MM-DD'),
      },
    },
    (args, client) => client.post('/targets', args),
  );

  registerJsonTool(
    server,
    ctx,
    'target_update',
    {
      description:
        'PATCH /targets/:id — change, archive or restore a target (admins only). Record progress with ' +
        'target_manage_entry instead.',
      inputSchema: {
        id: targetId,
        label: z.string().max(80).optional(),
        unit: z.string().max(24).optional(),
        targetValue: targetValue.optional(),
        dueDate: dueDate.describe('YYYY-MM-DD; null removes it'),
        archived: z.boolean().optional().describe('false restores an archived target'),
      },
    },
    (args, client) => {
      const { id, ...body } = args;
      return client.patch(`/targets/${encodeURIComponent(id)}`, body);
    },
  );

  registerJsonTool(
    server,
    ctx,
    'target_manage_entry',
    {
      description:
        'Record progress towards a target, or delete an entry recorded by mistake (admins only). Recording also ' +
        'notifies the chat groups that follow the targets.',
      inputSchema: z.discriminatedUnion('action', [
        z.object({
          action: z.literal('record'),
          id: targetId,
          amount: z
            .number()
            .int()
            .positive()
            .describe('What is added to the total, not the new total'),
          reason: z.string().max(280).describe('Where the progress comes from'),
          occurredAt: z
            .string()
            .optional()
            .describe(
              'ISO 8601 with a time and a time zone, not in the future; default now',
            ),
        }),
        z.object({
          action: z.literal('delete'),
          id: targetId,
          entryId: z.string(),
          confirm: z
            .literal(true)
            .describe('Must be true to execute this destructive action'),
        }),
      ]),
    },
    (args, client) => {
      const path = `/targets/${encodeURIComponent(args.id)}/entries`;
      if (args.action === 'delete') {
        return client.delete(`${path}/${encodeURIComponent(args.entryId)}`);
      }
      return client.post(path, {
        id: randomUUID(),
        amount: args.amount,
        reason: args.reason,
        occurredAt: args.occurredAt ?? new Date().toISOString(),
      });
    },
  );
}
