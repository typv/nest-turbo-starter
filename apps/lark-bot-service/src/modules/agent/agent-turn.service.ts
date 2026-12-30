import {
  BeginLarkAgentTurnResponse,
  LarkAgentErrorCode,
  ProjectGrpcService,
} from '@app/common';
import {
  DEFAULT_AGENT_CONFIG,
  LarkAgentConfig,
} from '@app/common/lark-agent/agent-config';
import { MicroserviceName, MS_INJECTION_TOKEN } from '@app/core';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Transport } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { AgentModelClient } from './agent-model-client';
import {
  buildSystemPrompt,
  buildWorkspacePrompt,
  MessageMention,
  nameMentions,
} from './agent-prompt';
import { buildAgentReply } from './agent-reply';
import { AgentRunner } from './agent-runner';
import { sessionKey } from './agent-session-store';
import { errorSummary } from './error-summary';
import {
  FAILURE_TEXT,
  PostNode,
  REJECTIONS,
  textReply,
} from '../lark/lark-command-reply';

const BEGIN_TIMEOUT_MS = 15_000;
const WORKING_AFTER_MS = 10_000;

const WORKING_TEXT = 'Mình đang xử lý…';
const BUSY_TEXT = 'Mình đang làm yêu cầu trước của bạn, bạn đợi mình trả lời xong nhé.';

const AI_UNAVAILABLE_TEXT = 'Trợ lý AI đang không dùng được, bạn thử lại sau nhé.';
const DAILY_LIMIT_TEXT =
  'Workspace này đã dùng hết lượt hỏi trợ lý AI trong 24 giờ qua. Bạn thử lại sau nhé.';

const AGENT_REJECTIONS: Record<
  Exclude<LarkAgentErrorCode, 'agent_disabled' | 'agent_daily_limit'>,
  string
> = {
  integration_unavailable: REJECTIONS.integration_unavailable,
  sender_not_linked: REJECTIONS.sender_not_linked,
  not_allowed: REJECTIONS.not_allowed,
};

/** A message to the bot, with the ways to answer it. */
export interface AgentMessage {
  workspaceId: string;
  groupChatId: string;
  messageId: string;
  senderOpenId: string;
  /** Without the mention of the bot; other mentions are still placeholders. */
  text: string;
  mentions: MessageMention[];
  /** `uuid` separates several replies to one message; Lark drops a repeated one. */
  reply(content: PostNode[][], uuid?: string): void;
  /** Handles the message without the AI; `reason` is told to a sender who typed no command. */
  runCommand(reason: string): Promise<void>;
}

@Injectable()
export class AgentTurnService {
  private readonly logger = new Logger(AgentTurnService.name);
  private readonly busySenders = new Set<string>();

  constructor(
    @Inject(MS_INJECTION_TOKEN(MicroserviceName.ProjectService, Transport.GRPC))
    private readonly projectService: ProjectGrpcService,
    private readonly configService: ConfigService,
    private readonly model: AgentModelClient,
    private readonly runner: AgentRunner,
  ) {}

  isConfigured(): boolean {
    return this.model.isConfigured();
  }

  /**
   * Registers the message and answers it in the background. Resolves to false when the
   * workspace has the agent off, and throws when PM is unreachable; both leave it unhandled.
   */
  async start(message: AgentMessage): Promise<boolean> {
    const { senderOpenId } = message;
    const turn = await firstValueFrom(
      this.projectService
        .beginLarkAgentTurn({
          workspaceId: message.workspaceId,
          groupChatId: message.groupChatId,
          messageId: message.messageId,
          senderOpenId,
          dailyLimit: this.configService.get<number>('app.aiDailyTurnLimit'),
        })
        .pipe(timeout(BEGIN_TIMEOUT_MS)),
    );
    if (turn.status === 'duplicate') return true;
    if (turn.status !== 'ok') {
      if (turn.errorCode === 'agent_disabled') return false;
      if (turn.errorCode === 'agent_daily_limit') {
        await message.runCommand(DAILY_LIMIT_TEXT);
        return true;
      }
      message.reply(textReply(AGENT_REJECTIONS[turn.errorCode] ?? FAILURE_TEXT));
      return true;
    }
    if (this.busySenders.has(senderOpenId)) {
      message.reply(textReply(BUSY_TEXT));
      return true;
    }
    this.busySenders.add(senderOpenId);
    void this.answer(message, turn).finally(() => this.busySenders.delete(senderOpenId));
    return true;
  }

  private async answer(message: AgentMessage, turn: BeginLarkAgentTurnResponse) {
    const { messageId, workspaceId } = message;
    const startedAt = Date.now();
    const working = setTimeout(
      () => message.reply(textReply(WORKING_TEXT), `${messageId}:working`),
      WORKING_AFTER_MS,
    );
    try {
      const config = readConfig(turn.agentConfigJson);
      const outcome = await this.runner.run({
        sessionKey: sessionKey(message.groupChatId, message.senderOpenId),
        messageId,
        text: nameMentions(message.text, message.mentions, turn.members),
        systemPrompt: buildSystemPrompt(turn, workspaceId) + buildWorkspacePrompt(config),
        config,
        accessToken: turn.accessToken,
      });
      this.logger.log(
        `${messageId} in workspace ${workspaceId}: ${outcome.status}, ${outcome.reports.filter(({ result }) => result.status !== 'failed').length} changes, ${outcome.held.length} held, ${Date.now() - startedAt} ms`,
      );
      clearTimeout(working);
      if (outcome.status === 'unavailable') await message.runCommand(AI_UNAVAILABLE_TEXT);
      else message.reply(buildAgentReply(outcome, turn));
    } catch (error) {
      this.logger.error(`${messageId} failed: ${errorSummary(error)}`);
      message.reply(textReply(FAILURE_TEXT));
    } finally {
      clearTimeout(working);
    }
  }
}

/** Throws on settings it cannot read: running without them could do what they forbid. */
function readConfig(json: string | undefined): LarkAgentConfig {
  return json ? { ...DEFAULT_AGENT_CONFIG, ...JSON.parse(json) } : DEFAULT_AGENT_CONFIG;
}
