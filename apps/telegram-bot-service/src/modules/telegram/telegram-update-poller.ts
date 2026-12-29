/* oxlint-disable no-await-in-loop -- getUpdates batches and their updates are handled strictly in order */
import { ProjectGrpcService } from '@app/common';
import { MicroserviceName, MS_INJECTION_TOKEN } from '@app/core';
import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { Transport } from '@nestjs/microservices';
import { setTimeout as sleep } from 'node:timers/promises';
import { firstValueFrom, Observable, timeout } from 'rxjs';
import { TelegramApiClient, TelegramApiError } from './telegram-api-client';
import { errorName } from './telegram-delivery-worker';
import { connectedReply, parseLinkCommand } from './telegram-link-command';

const CHANNEL = 'telegram';
const LONG_POLL_SECONDS = 30;
const ERROR_BACKOFF_MS = 5_000;
const CONFLICT_BACKOFF_MS = 30_000;
/** An update that keeps failing is skipped after this many tries so the queue moves on. */
const MAX_UPDATE_ATTEMPTS = 5;

interface TelegramChat {
  id: number;
  type: 'private' | 'group' | 'supergroup' | 'channel';
  title?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    chat: TelegramChat;
    text?: string;
    migrate_to_chat_id?: number;
  };
  my_chat_member?: {
    chat: TelegramChat;
    new_chat_member: { status: string };
  };
}

/**
 * Long-polls `getUpdates` for /link commands and chat lifecycle changes.
 * Telegram allows a single `getUpdates` consumer per bot: run one replica.
 */
@Injectable()
export class TelegramUpdatePoller implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TelegramUpdatePoller.name);
  private readonly abort = new AbortController();
  private botUsername?: string;
  private offset?: number;
  private failedUpdateId?: number;
  private failedAttempts = 0;
  private lastPollAt?: string;
  private lastErrorCode?: string;

  constructor(
    @Inject(MS_INJECTION_TOKEN(MicroserviceName.ProjectService, Transport.GRPC))
    private readonly projectService: ProjectGrpcService,
    private readonly telegram: TelegramApiClient,
  ) {}

  onApplicationBootstrap() {
    if (!this.telegram.isConfigured()) return;
    void this.run();
  }

  onModuleDestroy() {
    this.abort.abort();
  }

  getHealth() {
    return {
      botUsername: this.botUsername ?? null,
      lastUpdatePollAt: this.lastPollAt ?? null,
      lastUpdateErrorCode: this.lastErrorCode ?? null,
    };
  }

  private async run() {
    while (!this.abort.signal.aborted) {
      try {
        if (!this.botUsername) {
          const me = await this.telegram.call<{ username?: string }>('getMe', {});
          this.botUsername = me.username;
        }
        const updates = await this.telegram.call<TelegramUpdate[]>(
          'getUpdates',
          {
            offset: this.offset,
            timeout: LONG_POLL_SECONDS,
            allowed_updates: ['message', 'my_chat_member'],
          },
          { timeoutMs: (LONG_POLL_SECONDS + 10) * 1000, signal: this.abort.signal },
        );
        this.lastPollAt = new Date().toISOString();
        this.lastErrorCode = undefined;
        await this.processBatch(updates);
      } catch (error) {
        if (this.abort.signal.aborted) return;
        const conflict = error instanceof TelegramApiError && error.errorCode === 409;
        this.lastErrorCode =
          error instanceof TelegramApiError
            ? `telegram_${error.errorCode}`
            : errorName(error);
        this.logger.warn(
          conflict
            ? 'Another getUpdates consumer or a webhook is active for this bot'
            : `Telegram update poll failed: ${this.lastErrorCode}`,
        );
        await sleep(conflict ? CONFLICT_BACKOFF_MS : ERROR_BACKOFF_MS, undefined, {
          signal: this.abort.signal,
        }).catch(() => undefined);
      }
    }
  }

  /** Advances the offset only past handled updates; a failing one is retried, then skipped. */
  private async processBatch(updates: TelegramUpdate[]) {
    for (const update of updates) {
      try {
        await this.handle(update);
      } catch (error) {
        this.failedAttempts =
          this.failedUpdateId === update.update_id ? this.failedAttempts + 1 : 1;
        this.failedUpdateId = update.update_id;
        this.logger.warn(
          `Telegram update ${update.update_id} failed (${this.failedAttempts}/${MAX_UPDATE_ATTEMPTS}): ${errorName(error)}`,
        );
        if (this.failedAttempts < MAX_UPDATE_ATTEMPTS) {
          await sleep(ERROR_BACKOFF_MS, undefined, { signal: this.abort.signal }).catch(
            () => undefined,
          );
          return;
        }
      }
      this.offset = update.update_id + 1;
    }
  }

  private async handle(update: TelegramUpdate) {
    const membership = update.my_chat_member;
    if (membership && ['left', 'kicked'].includes(membership.new_chat_member.status)) {
      await this.rpc(
        this.projectService.markIntegrationDestinationRemoved({
          channel: CHANNEL,
          destinationId: String(membership.chat.id),
          errorCode: 'bot_removed',
        }),
      );
      return;
    }

    const message = update.message;
    if (!message) return;
    if (message.migrate_to_chat_id !== undefined) {
      await this.rpc(
        this.projectService.updateIntegrationDestination({
          channel: CHANNEL,
          oldDestinationId: String(message.chat.id),
          newDestinationId: String(message.migrate_to_chat_id),
        }),
      );
      return;
    }

    const command = parseLinkCommand(message.text, this.botUsername);
    if (command.kind === 'none') return;
    const isGroup = message.chat.type === 'group' || message.chat.type === 'supergroup';
    if (!isGroup) {
      await this.reply(
        message.chat.id,
        'Add me to the Telegram group you want to connect, then send /link CODE in that group.',
      );
      return;
    }
    if (command.kind === 'missing_code') {
      await this.reply(message.chat.id, 'Send /link CODE using the code from Circle.');
      return;
    }

    const result = await this.rpc(
      this.projectService.consumeIntegrationLinkCode({
        channel: CHANNEL,
        code: command.code,
        destinationId: String(message.chat.id),
        destinationName: message.chat.title ?? '',
      }),
    );
    await this.reply(
      message.chat.id,
      result.success
        ? connectedReply(result.scopeType, result.scopeName)
        : 'This code is invalid or has expired. Create a new one in Circle.',
    );
  }

  private rpc<T>(call: Observable<T>): Promise<T> {
    return firstValueFrom(call.pipe(timeout(10_000)));
  }

  private async reply(chatId: number, html: string) {
    try {
      await this.telegram.call('sendMessage', {
        chat_id: chatId,
        text: html,
        parse_mode: 'HTML',
      });
    } catch (error) {
      // A missing reply must not block the update queue.
      this.logger.warn(
        `Telegram reply failed: ${error instanceof TelegramApiError ? error.errorCode : errorName(error)}`,
      );
    }
  }
}
