import {
  IntegrationDeliveryBundle,
  IntegrationDeliveryItem,
  ProjectGrpcService,
} from '@app/common';
import { MicroserviceName, MS_INJECTION_TOKEN } from '@app/core';
import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Transport } from '@nestjs/microservices';
import { randomUUID } from 'node:crypto';
import { firstValueFrom, Observable, timeout } from 'rxjs';
import { isRecurringEvent, renderRecurringMessage } from './recurring-message-renderer';
import { isServerEvent, renderServerMessage } from './server-message-renderer';
import { isTargetEvent, renderTargetMessage } from './target-message-renderer';
import { TelegramApiClient } from './telegram-api-client';
import { classifyTelegramError } from './telegram-error-classifier';
import {
  ActivityPayload,
  parseActivityPayload,
  renderActivityMessage,
} from './telegram-message-renderer';

const CHANNEL = 'telegram';
const BATCH_SIZE = 10;
const LEASE_SECONDS = 60;
const RPC_TIMEOUT_MS = 10_000;

/** Pulls claimed bundles from project-service and posts them to Telegram groups. */
@Injectable()
export class TelegramDeliveryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramDeliveryWorker.name);
  private readonly workerId = randomUUID();
  private readonly webBaseUrl: string;
  private timer?: NodeJS.Timeout;
  private running = false;
  private lastSuccessfulPollAt?: string;
  private lastErrorCode?: string;

  constructor(
    @Inject(MS_INJECTION_TOKEN(MicroserviceName.ProjectService, Transport.GRPC))
    private readonly projectService: ProjectGrpcService,
    private readonly telegram: TelegramApiClient,
    private readonly configService: ConfigService,
  ) {
    this.webBaseUrl = this.configService.get<string>('app.webBaseUrl') || '';
  }

  onModuleInit() {
    if (!this.telegram.isConfigured()) {
      this.logger.warn('TELEGRAM_BOT_TOKEN is not set; Telegram delivery is disabled');
      return;
    }
    const interval = this.configService.get<number>('app.workerPollIntervalMs') || 3000;
    void this.poll();
    this.timer = setInterval(() => void this.poll(), interval);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  getHealth() {
    return {
      configured: this.telegram.isConfigured(),
      worker: this.running ? 'processing' : 'idle',
      lastSuccessfulPollAt: this.lastSuccessfulPollAt ?? null,
      lastErrorCode: this.lastErrorCode ?? null,
    };
  }

  private async poll() {
    if (this.running) return;
    this.running = true;
    try {
      const response = await firstValueFrom(
        this.projectService
          .claimIntegrationDeliveries({
            channel: CHANNEL,
            workerId: this.workerId,
            limit: BATCH_SIZE,
            leaseSeconds: LEASE_SECONDS,
          })
          .pipe(timeout(15_000)),
      );
      this.lastSuccessfulPollAt = new Date().toISOString();
      this.lastErrorCode = undefined;
      // Bundles target different chats (one per subscription), so send them in parallel.
      await Promise.all((response.bundles ?? []).map((bundle) => this.deliver(bundle)));
    } catch (error) {
      this.lastErrorCode = errorName(error);
      this.logger.error(`Telegram delivery poll failed: ${this.lastErrorCode}`);
    } finally {
      this.running = false;
    }
  }

  private async deliver(bundle: IntegrationDeliveryBundle) {
    const deliveryIds = bundle.deliveryIds ?? [];
    const text = renderBundle(bundle.items ?? [], this.webBaseUrl);
    if (!text) {
      await this.reportFailure(deliveryIds, {
        errorCode: 'unrenderable_payload',
        retryable: false,
      });
      return;
    }

    try {
      await this.telegram.call('sendMessage', {
        chat_id: bundle.destinationId,
        text,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      });
    } catch (error) {
      await this.handleSendError(bundle, error);
      return;
    }

    try {
      const result = await firstValueFrom(
        this.projectService
          .acknowledgeIntegrationDelivery({ deliveryIds, workerId: this.workerId })
          .pipe(timeout(RPC_TIMEOUT_MS)),
      );
      if (!result.success) {
        this.logger.warn(`Acknowledgement rejected for bundle of ${deliveryIds.length}`);
      }
    } catch (error) {
      // The lease expires and the bundle is re-sent: at-least-once by design.
      this.logger.error(`Could not acknowledge Telegram delivery: ${errorName(error)}`);
    }
  }

  private async handleSendError(bundle: IntegrationDeliveryBundle, error: unknown) {
    const failure = classifyTelegramError(error);
    this.logger.warn(
      `Telegram send failed for subscription ${bundle.subscriptionId}: ${failure.errorCode}`,
    );
    const deliveryIds = bundle.deliveryIds ?? [];
    switch (failure.kind) {
      case 'migrate':
        await this.rpc(
          this.projectService.updateIntegrationDestination({
            channel: CHANNEL,
            oldDestinationId: bundle.destinationId,
            newDestinationId: failure.newChatId,
          }),
          'update destination',
        );
        await this.reportFailure(deliveryIds, {
          errorCode: failure.errorCode,
          retryable: true,
        });
        return;
      case 'disable':
        await this.reportFailure(deliveryIds, {
          errorCode: failure.errorCode,
          disableSubscription: true,
        });
        return;
      case 'permanent':
        await this.reportFailure(deliveryIds, {
          errorCode: failure.errorCode,
          retryable: false,
        });
        return;
      case 'retry':
        await this.reportFailure(deliveryIds, {
          errorCode: failure.errorCode,
          retryable: true,
          retryAfterSeconds: failure.retryAfterSeconds,
          keepRetrying: failure.keepRetrying,
        });
        return;
    }
  }

  private reportFailure(
    deliveryIds: string[],
    failure: {
      errorCode: string;
      retryable?: boolean;
      retryAfterSeconds?: number;
      disableSubscription?: boolean;
      keepRetrying?: boolean;
    },
  ) {
    return this.rpc(
      this.projectService.failIntegrationDelivery({
        deliveryIds,
        workerId: this.workerId,
        ...failure,
      }),
      'record failure',
    );
  }

  private async rpc<T>(call: Observable<T>, action: string) {
    try {
      return await firstValueFrom(call.pipe(timeout(RPC_TIMEOUT_MS)));
    } catch (error) {
      this.logger.error(`Could not ${action}: ${errorName(error)}`);
      return undefined;
    }
  }
}

/** Target, server and recurring task events are never bundled, so they arrive as the only item. */
function renderBundle(items: IntegrationDeliveryItem[], webBaseUrl: string) {
  const [first] = items;
  if (first && isTargetEvent(first.eventType)) {
    return renderTargetMessage(first.eventType, first.payloadJson, webBaseUrl);
  }
  if (first && isServerEvent(first.eventType)) {
    return renderServerMessage(first.payloadJson, webBaseUrl);
  }
  if (first && isRecurringEvent(first.eventType)) {
    return renderRecurringMessage(first.payloadJson, webBaseUrl);
  }
  const payloads = items
    .map((item) => parseActivityPayload(item.payloadJson))
    .filter((payload): payload is ActivityPayload => payload !== null);
  return renderActivityMessage(payloads, webBaseUrl);
}

export function errorName(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code: unknown }).code).slice(0, 80);
  }
  return error instanceof Error ? error.name : 'unknown_error';
}
