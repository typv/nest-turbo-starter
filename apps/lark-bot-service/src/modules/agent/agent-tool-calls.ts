import { followUpsOf, LarkAgentConfig } from '@app/common/lark-agent/agent-config';
import { findToolEntry } from '@app/common/lark-agent/agent-tool-catalog';
import { Logger } from '@nestjs/common';
import type {
  ChatCompletionMessageToolCall,
  ChatCompletionToolMessageParam,
} from 'openai/resources/chat/completions';
import { collectNames, fieldLabel } from './agent-call-text';
import {
  AgentCall,
  classifyCall,
  findRefusal,
  MAX_UNCONFIRMED_WRITES,
} from './agent-policy';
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

const DENIED_TEXT = 'Quản trị viên đã tắt thao tác này cho bot.';
const ASK_FOR_FIELDS_TEXT =
  'Not executed. Ask the sender for these values; never choose them yourself.';

/** A write that was started or refused, with what came of it. */
export interface CallReport {
  call: AgentCall;
  result: ToolResult;
}

export interface TurnProgress {
  reports: readonly CallReport[];
  held: readonly AgentCall[];
  names: Names;
  /** Follow-ups the model was already reminded of; each is given once per message. */
  followedUp: ReadonlySet<string>;
}

export interface CallContext {
  tools: AgentTool[];
  session: AgentToolSession;
  config: LarkAgentConfig;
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
      typeof call !== 'string' && classifyCall(call, context.config) === 'read'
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
    let reminder = '';
    if (typeof call === 'string') {
      text = call;
    } else if (reads[index]) {
      text = reads[index].text;
    } else {
      // oxlint-disable-next-line no-await-in-loop -- a write can depend on the one before it
      ({ text, progress: current } = await writeOrHold(call, current, context));
      ({ text: reminder, progress: current } = remindOfFollowUps(
        current,
        context.config,
      ));
    }
    messages.push({
      role: 'tool',
      tool_call_id: toolCalls[index].id,
      // Added after the cut, so that a long result cannot push it out.
      content: cutResult(text) + (reminder && `\n${reminder}`),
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

/** The result of a call that the workspace's settings refuse, or undefined. */
export function refuseCall(
  call: AgentCall,
  config: LarkAgentConfig,
): ToolResult | undefined {
  const refusal = findRefusal(call, config);
  if (!refusal) return undefined;
  const fields = refusal.missing.map(fieldLabel).join(', ');
  return {
    status: 'failed',
    text: fields ? `Thiếu thông tin bắt buộc: ${fields}.` : DENIED_TEXT,
  };
}

/**
 * Reminds the model of what the administrator wants after the changes made so far. Only the
 * system prompt holds the instruction itself: text in a result is data, and could be forged.
 */
export function remindOfFollowUps(
  progress: TurnProgress,
  config: LarkAgentConfig,
): { text: string; progress: TurnProgress } {
  const due = progress.reports
    .filter(({ result }) => result.status === 'done')
    .flatMap(({ call }) => followUpsOf(config, call.tool, call.args.action))
    .filter(({ id }) => !progress.followedUp.has(id));
  if (due.length === 0) return { text: '', progress };
  const labels = due.map(({ tool }) => `"${findToolEntry(...splitKey(tool))?.label}"`);
  return {
    text: `[Hệ thống: làm tiếp các bước "Sau khi thao tác thành công" của ${[...new Set(labels)].join(', ')}.]`,
    progress: {
      ...progress,
      followedUp: new Set([...progress.followedUp, ...due.map(({ id }) => id)]),
    },
  };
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
  const refused = refuseCall(call, context.config);
  if (refused) {
    logger.log(`${context.logId} ${call.tool}: refused by the workspace settings`);
    const isRead = findToolEntry(call.tool, call.args.action)?.access === 'read';
    return {
      text:
        refused.text === DENIED_TEXT
          ? refused.text
          : `${refused.text} ${ASK_FOR_FIELDS_TEXT}`,
      // Reported, because the model may say that it was done.
      progress: isRead
        ? progress
        : { ...progress, reports: [...reports, { call, result: refused }] },
    };
  }
  if (
    classifyCall(call, context.config) === 'confirm' ||
    reports.length >= MAX_UNCONFIRMED_WRITES
  ) {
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
    args.identifier ??
    args.id ??
    args.title ??
    args.name ??
    args.label ??
    // Bills recorded together have no name of their own.
    JSON.stringify([args.projectId, args.month, args.bills]);
  return a.tool === b.tool && a.args.action === b.args.action && target(a) === target(b);
}

function isSameCall(a: AgentCall, b: AgentCall): boolean {
  return a.tool === b.tool && JSON.stringify(a.args) === JSON.stringify(b.args);
}

function splitKey(key: string): [tool: string, action: string | undefined] {
  const [tool, action] = key.split(':');
  return [tool, action];
}
