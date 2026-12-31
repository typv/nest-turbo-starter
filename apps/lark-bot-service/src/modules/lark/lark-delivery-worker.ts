import {
  decryptSecret,
  IntegrationDeliveryBundle,
  IntegrationDeliveryItem,
  LarkAppCredentials,
  ProjectGrpcService,
} from '@app/common';
import { isRecurringEvent } from '@app/common/utilities/recurring-message.util';
import { isServerEvent } from '@app/common/utilities/server-status-message.util';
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
import type { LarkCredentials } from './lark-client';
import { classifyLarkError } from './lark-error-classifier';
import { sendLarkMessage } from './lark-message-sender';
import { renderLarkRecurringMessage } from './lark-recurring-message';
import { renderLarkServerMessage } from './lark-server-message';
import { renderLarkTargetMessage } from './lark-target-message';

const CHANNEL = 'lark';
const BATCH_SIZE = 10;
const LEASE_SECONDS = 60;
const RPC_TIMEOUT_MS = 10_000;

/** Pulls claimed target and server messages from project-service and posts them to Lark groups. */
@Injectable()
export class LarkDeliveryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LarkDeliveryWorker.name);
  private readonly workerId = randomUUID();
  private readonly webBaseUrl: string;
  private timer?: NodeJS.Timeout;
  private running = false;
  private lastSuccessfulPollAt?: string;
  private lastErrorCode?: string;

  constructor(
    @Inject(MS_INJECTION_TOKEN(MicroserviceName.ProjectService, Transport.GRPC))
    private readonly projectService: ProjectGrpcService,
    private readonly configService: ConfigService,
  ) {
    this.webBaseUrl = this.configService.get<string>('app.webBaseUrl') || '';
  }

  onModuleInit() {
    const interval = this.configService.get<number>('app.workerPollIntervalMs') || 5000;
    void this.poll();
    this.timer = setInterval(() => void this.poll(), interval);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  getHealth() {
    return {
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
      // Bundles target different groups (one per subscription), so send them in parallel.
      await Promise.all((response.bundles ?? []).map((bundle) => this.deliver(bundle)));
    } catch (error) {
      this.lastErrorCode = errorName(error);
      this.logger.error(`Lark delivery poll failed: ${this.lastErrorCode}`);
    } finally {
      this.running = false;
    }
  }

  private async deliver(bundle: IntegrationDeliveryBundle) {
    const { deliveryIds, subscriptionId, lark } = bundle;
    if (!lark) {
      await this.reportFailure(bundle, {
        errorCode: 'lark_integration_disabled',
        retryable: false,
      });
      return;
    }
    // These events are never bundled, so they arrive as the only item.
    const [item] = bundle.items ?? [];
    const message = item && renderMessage(item, this.webBaseUrl);
    if (!message) {
      await this.reportFailure(bundle, {
        errorCode: 'unrenderable_payload',
        retryable: false,
      });
      return;
    }
    const credentials = readCredentials(lark);
    if (!credentials) {
      // A wrong encryption key on the server is not the group's fault.
      await this.reportFailure(bundle, {
        errorCode: 'lark_secret_unreadable',
        retryable: true,
        retryAfterSeconds: 60,
        keepRetrying: true,
      });
      return;
    }

    try {
      await sendLarkMessage(credentials, bundle.destinationId, message, deliveryIds[0]);
    } catch (error) {
      await this.handleSendError(bundle, error);
      return;
    }

    // When this fails, the lease expires and the message is sent again under the same uuid.
    const result = await this.rpc(
      this.projectService.acknowledgeIntegrationDelivery({
        deliveryIds,
        workerId: this.workerId,
      }),
      'acknowledge Lark delivery',
    );
    if (result && !result.success) {
      this.logger.warn(`Acknowledgement rejected for subscription ${subscriptionId}`);
    }
  }

  private async handleSendError(bundle: IntegrationDeliveryBundle, error: unknown) {
    const failure = classifyLarkError(error);
    const { errorCode } = failure;
    switch (failure.kind) {
      case 'disable':
        await this.reportFailure(bundle, { errorCode, disableSubscription: true });
        return;
      case 'permanent':
        await this.reportFailure(bundle, { errorCode, retryable: false });
        return;
      case 'retry':
        await this.reportFailure(bundle, {
          errorCode,
          retryable: true,
          retryAfterSeconds: failure.retryAfterSeconds,
          keepRetrying: failure.keepRetrying,
        });
        return;
    }
  }

  private reportFailure(
    { deliveryIds, subscriptionId }: IntegrationDeliveryBundle,
    failure: {
      errorCode: string;
      retryable?: boolean;
      retryAfterSeconds?: number;
      disableSubscription?: boolean;
      keepRetrying?: boolean;
    },
  ) {
    this.logger.warn(
      `Lark delivery failed for subscription ${subscriptionId}: ${failure.errorCode}`,
    );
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

function renderMessage(
  { eventType, payloadJson }: IntegrationDeliveryItem,
  webBaseUrl: string,
) {
  if (isServerEvent(eventType)) return renderLarkServerMessage(payloadJson, webBaseUrl);
  if (isRecurringEvent(eventType)) {
    return renderLarkRecurringMessage(payloadJson, webBaseUrl);
  }
  return renderLarkTargetMessage(eventType, payloadJson, webBaseUrl);
}

function readCredentials(lark: LarkAppCredentials): LarkCredentials | null {
  try {
    return {
      appId: lark.appId,
      appSecret: decryptSecret(lark.appSecretCiphertext),
      domain: lark.domain,
    };
  } catch {
    return null;
  }
}

function errorName(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code: unknown }).code).slice(0, 80);
  }
  return error instanceof Error ? error.name : 'unknown_error';
}
