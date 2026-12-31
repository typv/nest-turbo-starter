import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { registerJsonTool, ToolContext } from './tool-registration.util';

const month = () =>
  z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .describe('YYYY-MM');

const paymentDate = (description: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .describe(`YYYY-MM-DD, in the same month. ${description}`);

const workspaceId = z.string().describe('Workspace id or slug');
const projectId = z
  .string()
  .nullable()
  .describe('null for a bill shared by the workspace (admins only)');

const billFields = {
  name: z.string().describe('What was paid for, such as "VPS"'),
  amount: z.number().min(0).describe('In the currency of the bill, up to 2 decimals'),
  currency: z.enum(['VND', 'USD']),
};
const EXCHANGE_RATE =
  'VND for one USD, for USD bills only; null follows the monthly rates of the workspace';

export function registerCostTools(server: McpServer, ctx: ToolContext): void {
  registerJsonTool(
    server,
    ctx,
    'cost_list_bills',
    {
      description:
        'GET /costs/bills — list the bills of a period of at most 24 months, each with its amount in VND (vnd), ' +
        'and the monthly USD exchange rates of the workspace.',
      inputSchema: {
        workspaceId,
        from: month(),
        to: month(),
        projectId: z.string().optional(),
      },
    },
    (args, client) => client.get('/costs/bills', args),
  );

  registerJsonTool(
    server,
    ctx,
    'cost_create_bills',
    {
      description:
        'POST /costs/bills — record one or more bills of one month: all of them or none.',
      inputSchema: {
        workspaceId,
        projectId,
        month: month(),
        paymentDate: paymentDate('The day the bills were paid'),
        bills: z
          .array(
            z.object({
              ...billFields,
              exchangeRate: z
                .number()
                .positive()
                .nullable()
                .default(null)
                .describe(EXCHANGE_RATE),
              note: z.string().optional(),
            }),
          )
          .min(1)
          .max(100),
      },
    },
    (args, client) => client.post('/costs/bills', args),
  );

  registerJsonTool(
    server,
    ctx,
    'cost_update_bill',
    {
      description:
        'PUT /costs/bills/:id — replace every detail of a bill. Take the current values from cost_list_bills and ' +
        'send back the ones that stay the same.',
      inputSchema: {
        id: z.string().describe('Bill id'),
        projectId,
        month: month(),
        paymentDate: paymentDate(
          'Omit to keep the current date, unless the month changes; null removes it',
        ),
        ...billFields,
        exchangeRate: z.number().positive().nullable().describe(EXCHANGE_RATE),
        note: z.string().nullable().describe('null removes the note'),
      },
    },
    (args, client) => {
      const { id, ...body } = args;
      return client.put(`/costs/bills/${encodeURIComponent(id)}`, body);
    },
  );

  registerJsonTool(
    server,
    ctx,
    'cost_delete_bill',
    {
      description: 'DELETE /costs/bills/:id — permanently delete a bill and its files.',
      destructive: true,
      inputSchema: {
        id: z.string().describe('Bill id'),
        confirm: z
          .literal(true)
          .describe('Must be true to execute this destructive action'),
      },
    },
    (args, client) => client.delete(`/costs/bills/${encodeURIComponent(args.id)}`),
  );

  registerJsonTool(
    server,
    ctx,
    'cost_set_exchange_rate',
    {
      description:
        'PUT /costs/rates/:month — set the USD exchange rate of the workspace (admins only). Changes the VND ' +
        'amount of every USD bill that follows the workspace rates. cost_list_bills returns the current rates.',
      inputSchema: {
        workspaceId,
        month: month(),
        rate: z.number().positive().max(1_000_000).describe('VND for one USD'),
        scope: z
          .enum(['month', 'onward'])
          .describe(
            'month: that month only. onward: from that month until the next rate',
          ),
      },
    },
    (args, client) => {
      const { month: rateMonth, ...body } = args;
      return client.put(`/costs/rates/${encodeURIComponent(rateMonth)}`, body);
    },
  );

  registerJsonTool(
    server,
    ctx,
    'cost_delete_exchange_rate',
    {
      description:
        'DELETE /costs/rates/:month — remove the rate set in a month (admins only); the rate before it applies again.',
      destructive: true,
      inputSchema: {
        workspaceId,
        month: month(),
        confirm: z
          .literal(true)
          .describe('Must be true to execute this destructive action'),
      },
    },
    (args, client) =>
      client.delete(
        `/costs/rates/${encodeURIComponent(args.month)}?workspaceId=${encodeURIComponent(args.workspaceId)}`,
      ),
  );
}
