import { LarkAgentConfig } from '@app/common/lark-agent/agent-config';
import { Injectable, Logger } from '@nestjs/common';
import { runConversation } from './agent-conversation';
import { AgentModelClient } from './agent-model-client';
import { AgentCall, readDecision } from './agent-policy';
import { AgentSessionStore, Names } from './agent-session-store';
import {
  CallReport,
  lastAttempts,
  refuseCall,
  remindOfFollowUps,
  runCall,
} from './agent-tool-calls';
import { AgentToolsClient, AgentToolSession } from './agent-tools';
import { isOffTopic } from './agent-topic-guard';
import { errorSummary } from './error-summary';

const TURN_TIMEOUT_MS = 90_000;

const CANCELLED_TEXT = 'Đã huỷ, mình chưa thực hiện thao tác nào trong danh sách.';
const CONFIRMED_TEXT = 'Kết quả các thao tác bạn đã xác nhận:';
const NOT_STARTED_TEXT =
  'PM đang không kết nối được nên chưa thao tác nào chạy. Bạn nhắn "@bot đồng ý" lại sau ít phút nhé.';
const REPLACED_TEXT = 'Các thao tác chờ xác nhận trước đó đã được bỏ, chưa thực hiện.';
const STEP_LIMIT_TEXT =
  'Yêu cầu này cần quá nhiều bước nên mình dừng lại. Bạn chia nhỏ ra giúp mình nhé.';
const INTERRUPTED_TEXT = 'AI gặp lỗi giữa chừng nên mình dừng ở đây.';
const FOLLOW_UP_FAILED_TEXT = 'AI gặp lỗi nên các bước tự động sau đó chưa chạy.';
const NO_ANSWER_TEXT = 'Mình chưa có câu trả lời, bạn hỏi lại cụ thể hơn nhé.';

export interface AgentTurn {
  sessionKey: string;
  messageId: string;
  text: string;
  systemPrompt: string;
  accessToken: string;
  config: LarkAgentConfig;
}

export interface AgentOutcome {
  /** `unavailable`: the AI could not be used and nothing was, or might have been, changed. */
  status: 'done' | 'unavailable';
  text: string;
  reports: readonly CallReport[];
  held: readonly AgentCall[];
  names: Names;
}

/** Runs one message: a decision about pending calls, or a conversation with the model. */
@Injectable()
export class AgentRunner {
  private readonly logger = new Logger(AgentRunner.name);

  constructor(
    private readonly model: AgentModelClient,
    private readonly tools: AgentToolsClient,
    private readonly sessions: AgentSessionStore,
  ) {}

  async run(turn: AgentTurn): Promise<AgentOutcome> {
    const { sessionKey } = turn;
    const signal = AbortSignal.timeout(TURN_TIMEOUT_MS);
    const pending = this.sessions.pendingCalls(sessionKey);
    if (!pending) return this.answer(turn, signal);

    const decision = readDecision(turn.text);
    if (decision === 'confirm') return this.runPending(turn, pending, signal);

    // Any other message also drops them: a later "ok" could be meant for something else.
    this.sessions.dropPending(
      sessionKey,
      '[System: the calls that waited for confirmation were dropped and never ran.]',
    );
    if (decision === 'cancel') return this.done(turn, CANCELLED_TEXT);
    const outcome = await this.answer(turn, signal);
    return {
      ...outcome,
      text: [REPLACED_TEXT, outcome.text].filter(Boolean).join('\n'),
    };
  }

  private async answer(turn: AgentTurn, signal: AbortSignal): Promise<AgentOutcome> {
    const { config, messageId, sessionKey, text } = turn;
    const { topic } = config;
    if (topic.enabled) {
      const history = this.sessions.history(sessionKey);
      if (await isOffTopic(this.model, { scope: topic.scope, history, text, signal })) {
        this.logger.log(`${messageId} is off topic`);
        return this.done(turn, topic.refusal);
      }
    }
    return this.converse(turn, signal);
  }

  /**
   * Runs exactly the stored calls, with the access and the settings of the message that
   * confirmed them: an administrator may have turned something off in the meantime.
   */
  private async runPending(
    turn: AgentTurn,
    pending: readonly AgentCall[],
    signal: AbortSignal,
  ): Promise<AgentOutcome> {
    let session: AgentToolSession;
    try {
      session = await this.tools.connect(turn.accessToken, signal);
    } catch (error) {
      this.logger.warn(`${turn.messageId} tools unreachable: ${errorSummary(error)}`);
      return this.done(turn, NOT_STARTED_TEXT);
    }
    // Before the first call, so that no failure can leave them to run twice.
    this.sessions.dropPending(turn.sessionKey, '[System: the sender confirmed.]');
    const reports: CallReport[] = [];
    try {
      for (const call of pending) {
        const result =
          refuseCall(call, turn.config) ??
          // oxlint-disable-next-line no-await-in-loop -- in the order they were listed
          (await runCall(call, { session, signal, logId: turn.messageId }));
        reports.push({ call, result });
      }
    } finally {
      await session.close();
    }
    const results = reports.map(
      ({ call, result }) =>
        `${call.tool} ${JSON.stringify(call.args).slice(0, 200)}: ${result.status}`,
    );
    this.sessions.dropPending(
      turn.sessionKey,
      `[System: the sender confirmed the waiting calls. ${results.join('; ')}]`,
    );
    const reminder = remindOfFollowUps(
      { reports, held: [], names: new Map(), followedUp: new Set() },
      turn.config,
    );
    if (!reminder.text) return this.done(turn, CONFIRMED_TEXT, { reports });

    const next = await this.converse(
      { ...turn, text: reminder.text },
      signal,
      reminder.progress.followedUp,
    );
    const text = next.status === 'unavailable' ? FOLLOW_UP_FAILED_TEXT : next.text;
    return this.done(turn, [CONFIRMED_TEXT, text].filter(Boolean).join('\n'), {
      reports: [...reports, ...next.reports],
      held: next.held,
    });
  }

  private async converse(
    turn: AgentTurn,
    signal: AbortSignal,
    followedUp?: ReadonlySet<string>,
  ): Promise<AgentOutcome> {
    const { sessionKey } = turn;
    const note = this.sessions.note(sessionKey);
    const { end, answer, messages, progress } = await runConversation({
      model: this.model,
      toolsClient: this.tools,
      accessToken: turn.accessToken,
      config: turn.config,
      followedUp,
      history: [
        { role: 'system', content: turn.systemPrompt },
        ...this.sessions.history(sessionKey),
      ],
      text: note ? `${note}\n\n${turn.text}` : turn.text,
      signal,
      logId: turn.messageId,
    });
    const reports = lastAttempts(progress.reports);
    const { held } = progress;
    const nothingDone = reports.every(({ result }) => result.status === 'failed');
    if (end === 'failed' && nothingDone && held.length === 0) {
      return { status: 'unavailable', text: '', reports: [], held, names: new Map() };
    }
    this.sessions.addTurn(sessionKey, messages, progress.names, held);
    const text = {
      answered: answer || (held.length ? '' : NO_ANSWER_TEXT),
      step_limit: STEP_LIMIT_TEXT,
      failed: INTERRUPTED_TEXT,
    }[end];
    return this.done(turn, text, { reports, held });
  }

  private done(
    turn: AgentTurn,
    text: string,
    { reports = [], held = [] }: Partial<Pick<AgentOutcome, 'reports' | 'held'>> = {},
  ): AgentOutcome {
    const names = this.sessions.names(turn.sessionKey);
    return { status: 'done', text, reports, held, names };
  }
}
