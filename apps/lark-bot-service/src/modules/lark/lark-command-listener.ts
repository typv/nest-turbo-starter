import {
  decryptSecret,
  ExecuteLarkCommandResponse,
  LarkCommandChannel,
  ProjectGrpcService,
} from '@app/common';
import { MicroserviceName, MS_INJECTION_TOKEN } from '@app/core';
import { Client, EventDispatcher, LoggerLevel, WSClient } from '@larksuiteoapi/node-sdk';
import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Transport } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import {
  LarkCommand,
  LarkIncomingMessage,
  parseLarkCommand,
  readBotText,
} from './lark-command';
import {
  AGENT_HELP_TEXT,
  AMBIGUOUS_GROUP_TEXT,
  buildCommandReply,
  HELP_TEXT,
  MISSING_TITLE_TEXT,
  PostNode,
  sendReply,
  textReply,
  TOO_MANY_ASSIGNEES_TEXT,
} from './lark-command-reply';
import { AgentTurnService } from '../agent/agent-turn.service';

const REFRESH_INTERVAL_MS = 30_000;

interface LarkApp {
  appId: string;
  appSecret: string;
  domain: string;
  /** Workspaces served by this app, by their group chat id. */
  workspacesByChat: Map<string, string[]>;
}

interface LarkConnection {
  client: Client;
  socket: WSClient;
  botOpenId: string;
  workspacesByChat: Map<string, string[]>;
}

interface MessageEvent {
  sender: { sender_id?: { open_id?: string }; sender_type: string };
  message: {
    message_id: string;
    chat_id: string;
    message_type: string;
    content: string;
    mentions?: { key: string; id: { open_id?: string }; name?: string }[];
  };
}

interface CommandRequest {
  connection: LarkConnection;
  command: LarkCommand;
  workspaceIds: string[];
  senderOpenId: string;
  messageId: string;
  chatId: string;
}

/** Holds one long connection per configured Lark app and runs the commands sent to its bot. */
@Injectable()
export class LarkCommandListener implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LarkCommandListener.name);
  private readonly connections = new Map<string, LarkConnection>();
  private timer?: NodeJS.Timeout;
  private refreshing = false;

  constructor(
    @Inject(MS_INJECTION_TOKEN(MicroserviceName.ProjectService, Transport.GRPC))
    private readonly projectService: ProjectGrpcService,
    private readonly agent: AgentTurnService,
  ) {}

  onModuleInit() {
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), REFRESH_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    for (const key of [...this.connections.keys()]) this.disconnect(key);
  }

  getHealth() {
    return {
      agentConfigured: this.agent.isConfigured(),
      commandConnections: [...this.connections.values()].map(
        ({ socket }) => socket.getConnectionStatus().state,
      ),
    };
  }

  /** Follows the workspace settings: connects new apps and drops removed or changed ones. */
  private async refresh() {
    if (this.refreshing) return;
    this.refreshing = true;
    try {
      const { channels } = await firstValueFrom(
        this.projectService.listLarkCommandChannels({}).pipe(timeout(10_000)),
      );
      const apps = this.groupByApp(channels ?? []);
      for (const key of [...this.connections.keys()]) {
        if (!apps.has(key)) this.disconnect(key);
      }
      await Promise.all([...apps].map(([key, app]) => this.connect(key, app)));
    } catch (error) {
      this.logger.warn(`Lark command channels refresh failed: ${describe(error)}`);
    } finally {
      this.refreshing = false;
    }
  }

  private groupByApp(channels: LarkCommandChannel[]) {
    const apps = new Map<string, LarkApp>();
    for (const channel of channels) {
      let appSecret: string;
      try {
        appSecret = decryptSecret(channel.appSecretCiphertext);
      } catch {
        this.logger.warn(
          `Lark app secret of workspace ${channel.workspaceId} is unreadable`,
        );
        continue;
      }
      // The secret is part of the key: naming another workspace's app is not enough to join it.
      const key = JSON.stringify([channel.domain, channel.appId, appSecret]);
      const app = apps.get(key) ?? {
        appId: channel.appId,
        appSecret,
        domain: channel.domain,
        workspacesByChat: new Map<string, string[]>(),
      };
      app.workspacesByChat.set(channel.groupChatId, [
        ...(app.workspacesByChat.get(channel.groupChatId) ?? []),
        channel.workspaceId,
      ]);
      apps.set(key, app);
    }
    return apps;
  }

  private async connect(key: string, app: LarkApp) {
    const existing = this.connections.get(key);
    if (existing) {
      this.connections.set(key, { ...existing, workspacesByChat: app.workspacesByChat });
      return;
    }
    const credentials = {
      appId: app.appId,
      appSecret: app.appSecret,
      domain: app.domain,
      loggerLevel: LoggerLevel.error,
    };
    try {
      const client = new Client(credentials);
      const info = await client.request<{ code?: number; bot?: { open_id?: string } }>({
        method: 'GET',
        url: '/open-apis/bot/v3/info',
      });
      const botOpenId = info.bot?.open_id;
      if (!botOpenId) throw new Error(`bot info unavailable (code ${info.code})`);

      const socket = new WSClient({
        ...credentials,
        handshakeTimeoutMs: 15_000,
        onReady: () => this.logger.log(`Listening for commands of Lark app ${app.appId}`),
        onError: (error) => {
          this.logger.warn(`Lark app ${app.appId} disconnected: ${describe(error)}`);
          // Dropped here, so the next refresh starts it again.
          this.disconnect(key);
        },
      });
      this.connections.set(key, {
        client,
        socket,
        botOpenId,
        workspacesByChat: app.workspacesByChat,
      });
      await socket.start({
        eventDispatcher: new EventDispatcher({ loggerLevel: LoggerLevel.error }).register(
          {
            'im.message.receive_v1': (event: MessageEvent) =>
              this.handleMessage(key, event),
          },
        ),
      });
    } catch (error) {
      this.logger.warn(`Lark app ${app.appId} is unreachable: ${describe(error)}`);
      this.disconnect(key);
    }
  }

  private disconnect(key: string) {
    this.connections.get(key)?.socket.close({ force: true });
    this.connections.delete(key);
  }

  /** Throws when Circle is unreachable, so that Lark delivers the message again later. */
  private async handleMessage(key: string, { sender, message }: MessageEvent) {
    const connection = this.connections.get(key);
    const senderOpenId = sender.sender_id?.open_id;
    const workspaceIds = connection?.workspacesByChat.get(message.chat_id);
    if (!connection || !workspaceIds || sender.sender_type !== 'user' || !senderOpenId) {
      return;
    }

    const incoming: LarkIncomingMessage = {
      messageType: message.message_type,
      content: message.content,
      mentions: (message.mentions ?? []).map((mention) => ({
        key: mention.key,
        openId: mention.id.open_id ?? '',
        name: mention.name,
      })),
    };
    const command = parseLarkCommand(incoming, connection.botOpenId);
    if (command.kind === 'none') return;
    const request: CommandRequest = {
      connection,
      command,
      workspaceIds,
      senderOpenId,
      messageId: message.message_id,
      chatId: message.chat_id,
    };
    // With several workspaces in one group, the agent could not know which one is meant.
    const handled =
      this.agent.isConfigured() &&
      workspaceIds.length === 1 &&
      (await this.runAgent(request, incoming));
    if (!handled) await this.runCommand(request, request.messageId);
  }

  /** Resolves to false when the workspace has the agent off. */
  private async runAgent(
    request: CommandRequest,
    incoming: LarkIncomingMessage,
  ): Promise<boolean> {
    const { connection, command, messageId } = request;
    const text = readBotText(incoming, connection.botOpenId);
    if (!text) {
      this.reply(connection, messageId, textReply(AGENT_HELP_TEXT));
      return true;
    }
    return this.agent.start({
      workspaceId: request.workspaceIds[0],
      groupChatId: request.chatId,
      messageId,
      senderOpenId: request.senderOpenId,
      text,
      mentions: incoming.mentions,
      reply: (content, uuid) => this.reply(connection, messageId, content, uuid),
      runCommand: async (reason) => {
        if (command.kind === 'help') {
          this.reply(connection, messageId, textReply(`${reason}\n${HELP_TEXT}`));
          return;
        }
        // The agent has used up the message id, so the command needs its own.
        await this.runCommand(request, `${messageId}:command`);
      },
    });
  }

  /** `receiptId` identifies the command, which runs once however often it is delivered. */
  private async runCommand(
    {
      connection,
      command,
      workspaceIds,
      senderOpenId,
      messageId,
      chatId,
    }: CommandRequest,
    receiptId: string,
  ) {
    if (command.kind !== 'create' && command.kind !== 'assign') {
      this.reply(connection, messageId, textReply(usageText(command)));
      return;
    }
    if (workspaceIds.length > 1) {
      this.reply(connection, messageId, textReply(AMBIGUOUS_GROUP_TEXT));
      return;
    }

    const { kind, ...details } = command;
    const response: ExecuteLarkCommandResponse = await firstValueFrom(
      this.projectService
        .executeLarkCommand({
          workspaceId: workspaceIds[0],
          groupChatId: chatId,
          messageId: receiptId,
          senderOpenId,
          action: kind,
          ...details,
        })
        .pipe(timeout(15_000)),
    );
    if (response.status === 'duplicate') return;
    this.logger.log(
      `Lark ${kind} command in workspace ${workspaceIds[0]}: ${response.errorCode || response.issueIdentifier}`,
    );
    this.reply(connection, messageId, buildCommandReply(kind, response));
  }

  /** Not awaited by the handler: Lark sends the message again unless it is acknowledged quickly. */
  private reply(
    { client }: LarkConnection,
    messageId: string,
    content: PostNode[][],
    uuid?: string,
  ) {
    sendReply(client, messageId, content, uuid).catch((error) =>
      this.logger.warn(`Lark reply to ${messageId} failed: ${describe(error)}`),
    );
  }
}

function usageText(command: LarkCommand) {
  if (command.kind === 'too_many_assignees') return TOO_MANY_ASSIGNEES_TEXT;
  if (command.kind === 'missing_title') return MISSING_TITLE_TEXT;
  return HELP_TEXT;
}

/** Error text without request details: SDK errors carry the app credentials in their config. */
function describe(error: unknown) {
  return error instanceof Error ? error.message.slice(0, 200) : 'unknown error';
}
