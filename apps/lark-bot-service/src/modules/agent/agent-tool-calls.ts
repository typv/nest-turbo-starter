import { Logger } from '@nestjs/common';
import type {
  ChatCompletionMessageToolCall,
  ChatCompletionToolMessageParam,
} from 'openai/resources/chat/completions';
import { collectNames } from './agent-call-text';
import { AgentCall, classifyCall, MAX_UNCONFIRMED_WRITES } from './agent-policy';
import { cutResult } from './agent-result-text';
import { Names } from './agent-session-store';
import { AgentTool, AgentToolSession, ToolResult } from './agent-tools';

const MAX_HELD_CALLS = 20;
const HELD_TEXT =
  'Not executed. The system lists this call to the sender and runs it only if they confirm. Do not call it again and do not say it was done.';
const TOO_MANY_HELD_TEXT =
  'Not executed: too many calls are already waiting for confirmation. Tell the sender to ask for the rest afterwards.';
const UNSURE_TEXT =
  'It may or may not have been carried out. Check with a read tool before calling it again.';

/** A write that was started, with what came of it. */
export interface CallReport {
  call: AgentCall;
  result: ToolResult;
}

export interface TurnProgress {
  reports: readonly CallReport[];
  held: readonly AgentCall[];
  names: Names;
}

export interface CallContext {
  tools: AgentTool[];
  session: AgentToolSession;
  signal: AbortSignal;
  /** Prefix of the log lines, to find the calls of one message. */
  logId: string;
}

const logger = new Logger('AgentToolCalls');

/**
 * Runs the tool calls of one model reply: reads together, then writes in order. Calls that
 * need the sender are held instead. Every call gets a tool message, or the provider refuses
 * the conversation.
 */
export async function runToolCalls(
  toolCalls: ChatCompletionMessageToolCall[],
  progress: TurnProgress,
  context: CallContext,
): Promise<{ messages: ChatCompletionToolMessageParam[]; progress: TurnProgress }> {
  const calls = toolCalls.map((toolCall) => readCall(toolCall, context.tools));
  const reads = await Promise.all(
    calls.map((call) =>
      typeof call !== 'string' && classifyCall(call) === 'read'
        ? runCall(call, context)
        : undefined,
    ),
  );

  let current: TurnProgress = {
    ...progress,
    names: new Map([
      ...progress.names,
      ...reads.flatMap((result) => [...collectNames(result?.data)]),
    ]),
  };
  const messages: ChatCompletionToolMessageParam[] = [];
  for (const [index, call] of calls.entries()) {
    let text: string;
    if (typeof call === 'string') {
      text = call;
    } else if (reads[index]) {
      text = reads[index].text;
    } else {
      // oxlint-disable-next-line no-await-in-loop -- a write can depend on the one before it
      ({ text, progress: current } = await writeOrHold(call, current, context));
    }
    messages.push({
      role: 'tool',
      tool_call_id: toolCalls[index].id,
      content: cutResult(text),
    });
  }
  return { messages, progress: current };
}

/** Runs one call that is already allowed, and logs it without its arguments. */
export async function runCall(
  call: AgentCall,
  { session, signal, logId }: Pick<CallContext, 'session' | 'signal' | 'logId'>,
): Promise<ToolResult> {
  if (signal.aborted) return { status: 'failed', text: 'Not executed: out of time.' };
  const startedAt = Date.now();
  const result = await session.call(call, signal);
  logger.log(`${logId} ${call.tool}: ${result.status} in ${Date.now() - startedAt} ms`);
  return result;
}

/**
 * Leaves out the refused calls that the model tried again. The other refused ones stay in:
 * the model may say that everything was done.
 */
export function lastAttempts(reports: readonly CallReport[]): CallReport[] {
  return reports.filter(
    ({ call, result }, index) =>
      result.status !== 'failed' ||
      !reports.slice(index + 1).some((later) => isSameChange(later.call, call)),
  );
}

async function writeOrHold(
  call: AgentCall,
  progress: TurnProgress,
  context: CallContext,
): Promise<{ text: string; progress: TurnProgress }> {
  const { held, reports } = progress;
  if (classifyCall(call) === 'confirm' || reports.length >= MAX_UNCONFIRMED_WRITES) {
    if (held.some((other) => isSameCall(other, call))) {
      return { text: HELD_TEXT, progress };
    }
    return held.length < MAX_HELD_CALLS
      ? { text: HELD_TEXT, progress: { ...progress, held: [...held, call] } }
      : { text: TOO_MANY_HELD_TEXT, progress };
  }
  const result = await runCall(call, context);
  return {
    text: result.status === 'unsure' ? `${result.text} ${UNSURE_TEXT}` : result.text,
    progress: {
      ...progress,
      reports: [...reports, { call, result }],
      names: new Map([...progress.names, ...collectNames(result.data)]),
    },
  };
}

/** Returns the call, or the text that tells the model why it cannot be made. */
function readCall(
  toolCall: ChatCompletionMessageToolCall,
  tools: AgentTool[],
): AgentCall | string {
  const requested = 'function' in toolCall ? toolCall.function : undefined;
  const tool = tools.find(({ name }) => name === requested?.name);
  // Never held: confirming must not reach a tool the model is not given.
  if (!tool) return 'Unknown tool.';
  let args: unknown;
  try {
    args = JSON.parse(requested.arguments || '{}');
  } catch {
    return 'Not executed: the arguments are not valid JSON. Correct them and call again.';
  }
  if (!args || typeof args !== 'object' || Array.isArray(args)) {
    return 'Not executed: the arguments must be a JSON object.';
  }
  const { confirm: _confirm, ...rest } = args as Record<string, unknown>;
  return { tool: tool.name, args: rest, destructive: tool.destructive };
}

function isSameChange(a: AgentCall, b: AgentCall): boolean {
  const target = ({ args }: AgentCall) =>
    args.identifier ?? args.id ?? args.title ?? args.name;
  return a.tool === b.tool && a.args.action === b.args.action && target(a) === target(b);
}

function isSameCall(a: AgentCall, b: AgentCall): boolean {
  return a.tool === b.tool && JSON.stringify(a.args) === JSON.stringify(b.args);
}
