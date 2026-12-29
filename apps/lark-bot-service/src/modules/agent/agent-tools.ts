import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ErrorCode, Tool } from '@modelcontextprotocol/sdk/types.js';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChatCompletionFunctionTool } from 'openai/resources/chat/completions';
import { AgentCall, toToolArguments } from './agent-policy';
import { EXPOSED_TOOLS } from './agent-tool-catalog';
import { errorSummary } from './error-summary';

const TOOL_TIMEOUT_MS = 30_000;
const MAX_RESULT_BYTES = 20 * 1024;
const CUT_NOTE =
  '\n[Result cut at 20 KB. Narrow the query with filters, a smaller limit or an offset.]';

export interface AgentTool {
  name: string;
  destructive: boolean;
  definition: ChatCompletionFunctionTool;
}

export interface ToolResult {
  /** `unsure`: the connection broke, so the call may or may not have been carried out. */
  status: 'done' | 'failed' | 'unsure';
  text: string;
  /** The parsed result, when it is JSON. */
  data?: unknown;
}

export interface AgentToolSession {
  list(signal: AbortSignal): Promise<AgentTool[]>;
  /** Never throws: a failed call is a result the model can react to. */
  call(call: AgentCall, signal: AbortSignal): Promise<ToolResult>;
  close(): Promise<void>;
}

/** Opens mcp-server as the member a turn runs for. */
@Injectable()
export class AgentToolsClient {
  constructor(private readonly configService: ConfigService) {}

  async connect(accessToken: string, signal: AbortSignal): Promise<AgentToolSession> {
    const client = new Client({ name: 'lark-bot-service', version: '1.0.0' });
    const url = new URL(this.configService.get<string>('app.mcpServerUrl'));
    const transport = new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    await client.connect(transport, { signal, timeout: TOOL_TIMEOUT_MS });
    return {
      list: async (listSignal) => {
        const { tools } = await client.listTools(undefined, {
          signal: listSignal,
          timeout: TOOL_TIMEOUT_MS,
        });
        return toAgentTools(tools);
      },
      call: (call, callSignal) => callTool(client, call, callSignal),
      // The turn is over, so a failure to close changes nothing for it.
      close: () => client.close().catch(() => undefined),
    };
  }
}

/** Keeps the listed tools only, in the format of the model. */
export function toAgentTools(tools: Tool[]): AgentTool[] {
  return tools
    .filter(({ name }) => EXPOSED_TOOLS.has(name))
    .map(({ name, description, inputSchema, annotations }) => ({
      name,
      destructive: annotations?.destructiveHint === true,
      definition: {
        type: 'function',
        function: { name, description, parameters: toParameters(inputSchema) },
      },
    }));
}

/** `confirm` is left out: confirming is up to the sender, not to the model. */
function toParameters(inputSchema: Tool['inputSchema']): Record<string, unknown> {
  const { $schema: _schema, required, properties, ...schema } = inputSchema;
  const { confirm: _confirm, ...visible } = properties ?? {};
  return {
    ...schema,
    properties: visible,
    ...(required && { required: required.filter((name) => name !== 'confirm') }),
  };
}

/** Limits what one result adds to the conversation. */
export function cutResult(text: string): string {
  const bytes = Buffer.from(text);
  if (bytes.length <= MAX_RESULT_BYTES) return text;
  return bytes.subarray(0, MAX_RESULT_BYTES).toString().replace(/�$/, '') + CUT_NOTE;
}

async function callTool(
  client: Client,
  call: AgentCall,
  signal: AbortSignal,
): Promise<ToolResult> {
  try {
    const { content, isError } = await client.callTool(
      { name: call.tool, arguments: toToolArguments(call) },
      undefined,
      { signal, timeout: TOOL_TIMEOUT_MS },
    );
    const text = (content as { text?: string }[]).map((part) => part.text ?? '').join('');
    if (isError) return { status: 'failed', text };
    const data = parseJson(text);
    return {
      status: 'done',
      text: data === undefined ? text : JSON.stringify(data),
      data,
    };
  } catch (error) {
    return {
      status: wasRefused(error) ? 'failed' : 'unsure',
      text: `The tool could not be reached (${errorSummary(error)}).`,
    };
  }
}

/** True when the server answered that it did not run the call. */
function wasRefused(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code;
  return (
    code === ErrorCode.InvalidParams ||
    code === ErrorCode.MethodNotFound ||
    (typeof code === 'number' && code >= 400 && code < 500)
  );
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
