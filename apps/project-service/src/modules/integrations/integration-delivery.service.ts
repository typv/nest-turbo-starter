import {
  AcknowledgeIntegrationDeliveryRequest,
  ClaimIntegrationDeliveriesRequest,
  ClaimIntegrationDeliveriesResponse,
  FailIntegrationDeliveryRequest,
  IntegrationDeliveryBundle,
  IntegrationResult,
} from '@app/common';
import { EntityManager, EntityName, LockMode } from '@mikro-orm/core';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  acknowledgeDelivery,
  BUNDLE_MAX_WAIT_SECONDS,
  BUNDLE_QUIET_WINDOW_SECONDS,
  clampClaimLimit,
  clampLeaseSeconds,
  failDelivery,
  MAX_BUNDLE_SIZE,
  RETENTION_DAYS,
  sanitizeErrorCode,
} from './integration-delivery-transitions';
import { cancelPendingDeliveries } from './integration-subscription-state';
import {
  IntegrationChannel,
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationSubscription,
  RecurringTask,
  TargetNotificationConfig,
  WorkspaceLarkIntegration,
} from '../../data-access';

const KNOWN_CHANNELS: readonly IntegrationChannel[] = ['telegram', 'lark'];
const PURGE_INTERVAL_MS = 60 * 60 * 1000;

interface ClaimHeadRow {
  id: string;
  subscription_id: string;
  correlation_id: string | null;
}

/**
 * Internal contract used by channel adapters (via gRPC) to pull and settle deliveries.
 * Per subscription only one bundle is leased at a time, so each destination keeps its
 * order and a failing destination never blocks another.
 */
@Injectable()
export class IntegrationDeliveryService {
  private readonly logger = new Logger(IntegrationDeliveryService.name);
  private lastPurgeAt = 0;

  constructor(private readonly em: EntityManager) {}

  async claim(
    request: ClaimIntegrationDeliveriesRequest,
  ): Promise<ClaimIntegrationDeliveriesResponse> {
    const channel = this.requireChannel(request.channel);
    const workerId = request.workerId?.trim();
    if (!workerId) throw new BadRequestException('workerId is required');
    const limit = clampClaimLimit(request.limit);
    const leaseSeconds = clampLeaseSeconds(request.leaseSeconds);

    await this.purgeIfDue();

    const bundles = await this.em.transactional(async (tx) => {
      const sql = tx as SqlEntityManager;
      // Serialize claims per channel; the statements below are short.
      await sql.execute('select pg_advisory_xact_lock(hashtext(?))', [
        `integration_claim:${channel}`,
      ]);
      const heads = await sql.execute<ClaimHeadRow[]>(this.claimHeadsSql(sql), [
        channel,
        channel,
        BUNDLE_MAX_WAIT_SECONDS,
        BUNDLE_QUIET_WINDOW_SECONDS,
        limit,
      ]);
      const leased: IntegrationDeliveryBundle[] = [];
      for (const head of heads) {
        // oxlint-disable-next-line no-await-in-loop -- bundles are leased one subscription at a time inside the claim lock
        const bundle = await this.leaseBundle(sql, head, workerId, leaseSeconds);
        if (bundle) leased.push(bundle);
      }
      return leased;
    });
    return { bundles };
  }

  async acknowledge(
    request: AcknowledgeIntegrationDeliveryRequest,
  ): Promise<IntegrationResult> {
    const deliveries = await this.findLeased(request.deliveryIds, request.workerId);
    const now = new Date();
    for (const delivery of deliveries) acknowledgeDelivery(delivery, now);
    await this.em.flush();
    return { success: deliveries.length > 0, affected: deliveries.length };
  }

  async fail(request: FailIntegrationDeliveryRequest): Promise<IntegrationResult> {
    return this.em.transactional(async (tx) => {
      const deliveries = await this.findLeased(request.deliveryIds, request.workerId, tx);
      if (deliveries.length === 0) return { success: false, affected: 0 };
      const errorCode = sanitizeErrorCode(request.errorCode);

      if (request.disableSubscription) {
        const subscriptionIds = [...new Set(deliveries.map((d) => d.subscriptionId))];
        const subscriptions = await tx.find(IntegrationSubscription, {
          id: { $in: subscriptionIds },
        });
        for (const subscription of subscriptions) {
          subscription.status = 'needs_config';
          subscription.lastErrorCode = errorCode;
        }
        await cancelPendingDeliveries(tx, subscriptionIds, errorCode);
        return { success: true, affected: deliveries.length };
      }

      const now = new Date();
      for (const delivery of deliveries) {
        failDelivery(delivery, now, {
          errorCode,
          retryable: Boolean(request.retryable),
          retryAfterSeconds: Number(request.retryAfterSeconds) || 0,
          keepRetrying: Boolean(request.keepRetrying),
        });
      }
      return { success: true, affected: deliveries.length };
    });
  }

  /** Telegram groups upgraded to supergroups get a new chat id. */
  async updateDestination(
    channelInput: string,
    oldDestinationId: string,
    newDestinationId: string,
  ): Promise<IntegrationResult> {
    const channel = this.requireChannel(channelInput);
    if (!oldDestinationId || !newDestinationId || oldDestinationId === newDestinationId) {
      return { success: false, affected: 0 };
    }
    return this.em.transactional(async (tx) => {
      const subscriptions = await tx.find(IntegrationSubscription, {
        channel,
        destinationId: oldDestinationId,
      });
      for (const subscription of subscriptions) {
        // oxlint-disable-next-line no-await-in-loop -- each subscription checks its own scope for a duplicate
        const duplicate = await tx.findOne(IntegrationSubscription, {
          channel,
          scopeType: subscription.scopeType,
          scopeId: subscription.scopeId,
          destinationId: newDestinationId,
        });
        if (duplicate) {
          // The new chat is already linked to this scope: keep that one, retire the old.
          subscription.status = 'disabled';
          subscription.lastErrorCode = 'destination_migrated';
          // oxlint-disable-next-line no-await-in-loop -- sequential within one transaction
          await cancelPendingDeliveries(tx, [subscription.id], 'destination_migrated');
          // oxlint-disable-next-line no-await-in-loop -- sequential within one transaction
          await this.moveFollowed(tx, subscription, duplicate.id);
        } else {
          subscription.destinationId = newDestinationId;
        }
      }
      return { success: subscriptions.length > 0, affected: subscriptions.length };
    });
  }

  /** What the retired group follows is followed by the one that replaces it. */
  private async moveFollowed(
    tx: EntityManager,
    { id: oldId, workspaceId }: IntegrationSubscription,
    newId: string,
  ) {
    const configs = await tx.find(
      TargetNotificationConfig,
      { workspaceId },
      {
        lockMode: LockMode.PESSIMISTIC_WRITE,
        orderBy: { targetId: 'asc' },
        refresh: true,
      },
    );
    const tasks = await tx.find(
      RecurringTask,
      { workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE, orderBy: { id: 'asc' }, refresh: true },
    );
    for (const config of [...configs, ...tasks]) {
      if (!config.groupIds.includes(oldId)) continue;
      const groupIds = config.groupIds.map((id) => (id === oldId ? newId : id));
      config.groupIds = [...new Set(groupIds)];
    }
  }

  /** The bot was removed from the chat or the chat no longer exists. */
  async markDestinationRemoved(
    channelInput: string,
    destinationId: string,
    errorCode: string,
  ): Promise<IntegrationResult> {
    const channel = this.requireChannel(channelInput);
    if (!destinationId) return { success: false, affected: 0 };
    const code = sanitizeErrorCode(errorCode || 'destination_removed');
    return this.em.transactional(async (tx) => {
      const subscriptions = await tx.find(IntegrationSubscription, {
        channel,
        destinationId,
        status: 'active',
      });
      for (const subscription of subscriptions) {
        subscription.status = 'needs_config';
        subscription.lastErrorCode = code;
      }
      await cancelPendingDeliveries(
        tx,
        subscriptions.map((subscription) => subscription.id),
        code,
      );
      return { success: subscriptions.length > 0, affected: subscriptions.length };
    });
  }

  /** Removes settled deliveries and unreferenced events past the retention window. */
  async purgeExpired(now = new Date()): Promise<void> {
    const cutoff = new Date(now.getTime() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const em = this.em.fork();
    await em.nativeDelete(IntegrationDelivery, {
      status: { $in: ['sent', 'failed', 'cancelled'] },
      updatedAt: { $lt: cutoff },
    });
    const sql = em as SqlEntityManager;
    await sql.execute(
      `delete from ${this.table(sql, IntegrationEvent)} e where e.created_at < ? and not exists (select 1 from ${this.table(sql, IntegrationDelivery)} d where d.event_id = e.id)`,
      [cutoff],
    );
  }

  private async purgeIfDue() {
    if (Date.now() - this.lastPurgeAt < PURGE_INTERVAL_MS) return;
    this.lastPurgeAt = Date.now();
    try {
      await this.purgeExpired();
    } catch (error) {
      this.logger.warn(
        `Integration retention purge failed: ${error instanceof Error ? error.name : 'unknown_error'}`,
      );
    }
  }

  /**
   * Oldest pending delivery per active, un-leased subscription, provided it is due and
   * (for bulk operations) its correlation group has been quiet long enough.
   */
  private claimHeadsSql(sql: SqlEntityManager) {
    const deliveries = this.table(sql, IntegrationDelivery);
    const subscriptions = this.table(sql, IntegrationSubscription);
    return `
      with leased as (
        select distinct l.subscription_id from ${deliveries} l
        where l.channel = ? and l.status = 'pending' and l.lease_until > now()
      ),
      heads as (
        select distinct on (d.subscription_id)
          d.id, d.subscription_id, d.correlation_id, d.next_attempt_at, d.created_at
        from ${deliveries} d
        join ${subscriptions} s on s.id = d.subscription_id and s.status = 'active'
        where d.channel = ? and d.status = 'pending'
          and d.subscription_id not in (select subscription_id from leased)
        order by d.subscription_id, d.created_at, d.id
      )
      select h.id, h.subscription_id, h.correlation_id from heads h
      where (h.next_attempt_at is null or h.next_attempt_at <= now())
        and (h.correlation_id is null
          or h.created_at < now() - make_interval(secs => ?)
          or not exists (
          select 1 from ${deliveries} x
          where x.subscription_id = h.subscription_id
            and x.correlation_id = h.correlation_id
            and x.status = 'pending'
            and x.created_at > now() - make_interval(secs => ?)
        ))
      order by h.created_at
      limit ?`;
  }

  private async leaseBundle(
    sql: SqlEntityManager,
    head: ClaimHeadRow,
    workerId: string,
    leaseSeconds: number,
  ): Promise<IntegrationDeliveryBundle | null> {
    const deliveryIds = head.correlation_id
      ? (
          await sql.find(
            IntegrationDelivery,
            {
              subscriptionId: head.subscription_id,
              correlationId: head.correlation_id,
              status: 'pending',
            },
            {
              orderBy: { createdAt: 'ASC', id: 'ASC' },
              limit: MAX_BUNDLE_SIZE,
              fields: ['id'],
            },
          )
        ).map((delivery) => delivery.id)
      : [head.id];

    // Re-check status and subscription: an admin may have paused or removed the group
    // after the heads were selected (they do not take the claim lock).
    const [deliveries, subscription] = await Promise.all([
      sql.find(
        IntegrationDelivery,
        { id: { $in: deliveryIds }, status: 'pending' },
        { orderBy: { createdAt: 'ASC', id: 'ASC' } },
      ),
      sql.findOne(IntegrationSubscription, {
        id: head.subscription_id,
        status: 'active',
      }),
    ]);
    if (deliveries.length === 0 || !subscription) return null;
    const isLark = subscription.channel === 'lark';
    const larkApp = isLark
      ? await sql.findOne(WorkspaceLarkIntegration, {
          workspaceId: subscription.workspaceId,
          enabled: true,
        })
      : null;
    if (isLark && !larkApp) {
      // Skipping them would leave them at the head of the queue, ahead of other workspaces.
      await cancelPendingDeliveries(sql, [subscription.id], 'lark_integration_disabled');
      return null;
    }
    const leaseUntil = new Date(Date.now() + leaseSeconds * 1000);
    for (const delivery of deliveries) {
      delivery.attempts += 1;
      delivery.leaseOwner = workerId;
      delivery.leaseUntil = leaseUntil;
    }
    const events = await sql.find(IntegrationEvent, {
      id: { $in: deliveries.map((d) => d.eventId) },
    });
    await sql.flush();

    const eventById = new Map(events.map((event) => [event.id, event]));
    return {
      deliveryIds: deliveries.map((delivery) => delivery.id),
      subscriptionId: subscription.id,
      destinationId: subscription.destinationId,
      correlationId: head.correlation_id ?? undefined,
      attempts: Math.max(...deliveries.map((delivery) => delivery.attempts)),
      ...(larkApp && {
        lark: {
          appId: larkApp.appId,
          appSecretCiphertext: larkApp.appSecretCiphertext,
          domain: larkApp.domain,
        },
      }),
      items: deliveries.flatMap((delivery) => {
        const event = eventById.get(delivery.eventId);
        return event
          ? [
              {
                eventType: event.eventType,
                payloadJson: JSON.stringify(event.payload),
                createdAt: event.createdAt.toISOString(),
              },
            ]
          : [];
      }),
    };
  }

  private async findLeased(
    deliveryIds: string[] | undefined,
    workerId: string | undefined,
    em: EntityManager = this.em,
  ) {
    const ids = [...new Set(deliveryIds ?? [])].filter(Boolean);
    if (ids.length === 0 || !workerId) return [];
    return em.find(IntegrationDelivery, {
      id: { $in: ids },
      status: 'pending',
      leaseOwner: workerId,
    });
  }

  private requireChannel(channel: string | undefined): IntegrationChannel {
    if (!KNOWN_CHANNELS.includes(channel as IntegrationChannel)) {
      throw new BadRequestException('Unknown integration channel');
    }
    return channel as IntegrationChannel;
  }

  /** Schema-qualified table name, so raw SQL works in isolated test schemas too. */
  private table(sql: SqlEntityManager, entity: EntityName<object>) {
    const meta = sql.getMetadata().get(entity);
    const schema = meta.schema ?? sql.config.get('schema');
    return schema ? `"${schema}"."${meta.tableName}"` : `"${meta.tableName}"`;
  }
}
