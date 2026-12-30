import { LarkAgentConfig } from '@app/common/lark-agent/agent-config';
import { Logger } from '@nestjs/common';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { AgentModelClient } from './agent-model-client';
import { runToolCalls, TurnProgress } from './agent-tool-calls';
import { AgentToolsClient, AgentToolSession } from './agent-tools';
import { errorSummary } from './error-summary';

const MAX_MODEL_CALLS = 8;

export interface ConversationRequest {
  model: AgentModelClient;
  toolsClient: AgentToolsClient;
  accessToken: string;
  config: LarkAgentConfig;
  /** Follow-ups that were already given for this message. */
  followedUp?: ReadonlySet<string>;
  /** System prompt and earlier turns. */
  history: ChatCompletionMessageParam[];
  text: string;
  signal: AbortSignal;
  /** Prefix of the log lines, to find those of one message. */
  logId: string;
}

export interface Conversation {
  /** `failed`: the model or the tools could not be reached, or the time was up. */
  end: 'answered' | 'step_limit' | 'failed';
  answer: string;
  /** This turn's messages; every tool call among them has its result. */
  messages: ChatCompletionMessageParam[];
  progress: TurnProgress;
}

const logger = new Logger('AgentConversation');

/** Lets the model call tools until it answers. Never throws: what was done must be reported. */
export async function runConversation(
  request: ConversationRequest,
): Promise<Conversation> {
  const { signal, logId } = request;
  let messages: ChatCompletionMessageParam[] = [{ role: 'user', content: request.text }];
  let progress: TurnProgress = {
    reports: [],
    held: [],
    names: new Map(),
    followedUp: request.followedUp ?? new Set(),
  };
  let session: AgentToolSession | undefined;

  try {
    session = await request.toolsClient.connect(request.accessToken, signal);
    const tools = await session.list(signal);
    const definitions = tools.map(({ definition }) => definition);
    /* oxlint-disable no-await-in-loop -- each step answers the one before it */
    for (let step = 1; step <= MAX_MODEL_CALLS; step += 1) {
      const startedAt = Date.now();
      const { message, promptTokens, completionTokens } = await request.model.complete({
        messages: [...request.history, ...messages],
        tools: definitions,
        signal,
      });
      logger.log(
        `${logId} step ${step}: ${promptTokens} + ${completionTokens} tokens in ${Date.now() - startedAt} ms`,
      );
      const toolCalls = message.tool_calls ?? [];
      if (toolCalls.length === 0) {
        messages = [...messages, message];
        const answer = message.content?.trim() ?? '';
        return { end: 'answered', answer, messages, progress };
      }
      // Nobody would read the results of the last step, so its calls are not made.
      if (step < MAX_MODEL_CALLS) {
        const ran = await runToolCalls(toolCalls, progress, {
          tools,
          session,
          config: request.config,
          signal,
          logId,
        });
        messages = [...messages, message, ...ran.messages];
        progress = ran.progress;
      }
    }
    /* oxlint-enable no-await-in-loop */
    return { end: 'step_limit', answer: '', messages, progress };
  } catch (error) {
    logger.warn(`${logId} stopped: ${errorSummary(error)}`);
    return { end: 'failed', answer: '', messages, progress };
  } finally {
    await session?.close();
  }
}
