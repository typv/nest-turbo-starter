import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { registerJsonTool, ToolContext } from './tool-registration.util';

const taskId = z.string().describe('Recurring task id');
const name = z.string().max(120);
const note = z.string().max(2000).nullable().optional();
const dueMonth = z.number().int().min(1).max(12).optional().describe('Yearly tasks only');
const dueDay = z
  .number()
  .int()
  .min(1)
  .max(31)
  .optional()
  .describe('Monthly and yearly tasks only; a shorter month uses its last day');
const period = z
  .string()
  .describe(
    'YYYY-MM-DD for a daily task, YYYY-MM for a monthly one, YYYY for a yearly one',
  );

export function registerRecurringTaskTools(server: McpServer, ctx: ToolContext): void {
  registerJsonTool(
    server,
    ctx,
    'recurring_task_list',
    {
      description:
        'GET /recurring-tasks — list the daily, monthly and yearly tasks of a workspace. Each has its ' +
        '`current` period with `done` and `overdue`, the `missed` periods before it that are not done, and the ' +
        '`upcoming` period when it is due soon.',
      inputSchema: { workspaceId: z.string().describe('Workspace id or slug') },
    },
    (args, client) => client.get('/recurring-tasks', args),
  );

  registerJsonTool(
    server,
    ctx,
    'recurring_task_get_history',
    {
      description:
        'GET /recurring-tasks/:id/history — list the latest 31 periods of a task, newest first, with who ' +
        'completed them and when.',
      inputSchema: {
        id: taskId,
        before: period
          .optional()
          .describe('Only periods before this one; pass `nextBefore` for the next page'),
      },
    },
    ({ id, ...query }, client) =>
      client.get(`/recurring-tasks/${encodeURIComponent(id)}/history`, query),
  );

  registerJsonTool(
    server,
    ctx,
    'recurring_task_create',
    {
      description:
        'POST /recurring-tasks — create a task that comes back every day, month or year (admins only). Its ' +
        'reminders are off until an admin chooses the chat groups and times in the web app.',
      inputSchema: {
        workspaceId: z.string().describe('Workspace id or slug'),
        name,
        note,
        frequency: z
          .enum(['daily', 'monthly', 'yearly'])
          .describe('Cannot be changed later'),
        dueMonth,
        dueDay,
      },
    },
    (args, client) => client.post('/recurring-tasks', args),
  );

  registerJsonTool(
    server,
    ctx,
    'recurring_task_update',
    {
      description:
        'PATCH /recurring-tasks/:id — change the name, note or due date of a task (admins only). Mark it as ' +
        'done with recurring_task_manage_period instead.',
      inputSchema: { id: taskId, name: name.optional(), note, dueMonth, dueDay },
    },
    ({ id, ...body }, client) =>
      client.patch(`/recurring-tasks/${encodeURIComponent(id)}`, body),
  );

  registerJsonTool(
    server,
    ctx,
    'recurring_task_manage_period',
    {
      description:
        'Mark a recurring task as done in one period, or as not done again. Take the period from ' +
        'recurring_task_list; a period that is done is no longer reminded.',
      inputSchema: z.discriminatedUnion('action', [
        z.object({ action: z.literal('complete'), id: taskId, period }),
        z.object({ action: z.literal('reopen'), id: taskId, period }),
      ]),
    },
    (args, client) => {
      const path = `/recurring-tasks/${encodeURIComponent(args.id)}/periods/${encodeURIComponent(args.period)}`;
      return args.action === 'complete' ? client.put(path) : client.delete(path);
    },
  );
}
