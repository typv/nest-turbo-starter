import { EXPOSED_TOOLS } from '@app/common/lark-agent/agent-tool-catalog';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ErrorCode, Tool } from '@modelcontextprotocol/sdk/types.js';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChatCompletionFunctionTool } from 'openai/resources/chat/completions';
import { AgentCall, HIDDEN_PARAMETERS, toToolArguments } from './agent-policy';
import { resultText } from './agent-result-text';
import { errorSummary } from './error-summary';

const TOOL_TIMEOUT_MS = 30_000;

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

function toParameters(inputSchema: Tool['inputSchema']): Record<string, unknown> {
  const { $schema: _schema, required, properties, ...schema } = inputSchema;
  return {
    ...schema,
    properties: Object.fromEntries(
      Object.entries(properties ?? {}).filter(([name]) => !HIDDEN_PARAMETERS.has(name)),
    ),
    ...(required && {
      required: required.filter((name) => !HIDDEN_PARAMETERS.has(name)),
    }),
  };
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
      text: data === undefined ? text : resultText(data),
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
