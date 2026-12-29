import { EntityManager } from '@mikro-orm/core';
import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import type { IntegrationLinkCodeService } from './integration-link-code.service';
import { cancelPendingDeliveries } from './integration-subscription-state';
import { type IntegrationScopeType, IntegrationSubscription } from '../../data-access';

const LINK_CODES_PER_HOUR = 10;

/** Where Telegram groups are linked. Callers check access before passing one. */
export interface TelegramScope {
  workspaceId: string;
  scopeType: IntegrationScopeType;
  scopeId: string;
}

export async function listTelegramSubscriptions(em: EntityManager, scope: TelegramScope) {
  const subscriptions = await em.find(
    IntegrationSubscription,
    { channel: 'telegram', scopeType: scope.scopeType, scopeId: scope.scopeId },
    { orderBy: { createdAt: 'ASC' } },
  );
  return subscriptions.map(toResponse);
}

export async function createTelegramLinkCode(
  linkCodes: IntegrationLinkCodeService,
  scope: TelegramScope,
  createdBy: string,
) {
  const recent = await linkCodes.countRecent(
    scope.scopeType,
    scope.scopeId,
    new Date(Date.now() - 60 * 60 * 1000),
  );
  if (recent >= LINK_CODES_PER_HOUR) {
    throw new HttpException(
      `Too many link codes for this ${scope.scopeType}. Try again later.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
  return linkCodes.create({ ...scope, channel: 'telegram', createdBy });
}

export function updateTelegramSubscription(
  em: EntityManager,
  scope: TelegramScope,
  subscriptionId: string,
  changes: { eventFilter?: string[]; status?: 'active' | 'disabled' },
) {
  return em.transactional(async (tx) => {
    const subscription = await findSubscription(tx, scope, subscriptionId);
    if (changes.eventFilter !== undefined) {
      subscription.eventFilter = [...changes.eventFilter];
    }
    if (changes.status === 'disabled' && subscription.status !== 'disabled') {
      subscription.status = 'disabled';
      await cancelPendingDeliveries(tx, [subscription.id], 'subscription_disabled');
    } else if (changes.status === 'active') {
      subscription.status = 'active';
      subscription.lastErrorCode = null;
    }
    await tx.flush();
    return toResponse(subscription);
  });
}

export async function removeTelegramSubscription(
  em: EntityManager,
  scope: TelegramScope,
  subscriptionId: string,
) {
  await em.transactional(async (tx) => {
    const subscription = await findSubscription(tx, scope, subscriptionId);
    await cancelPendingDeliveries(tx, [subscription.id], 'subscription_removed');
    tx.remove(subscription);
  });
  return { success: true };
}

async function findSubscription(
  em: EntityManager,
  scope: TelegramScope,
  subscriptionId: string,
) {
  const subscription = await em.findOne(IntegrationSubscription, {
    id: subscriptionId,
    channel: 'telegram',
    ...scope,
  });
  if (!subscription) throw new NotFoundException('Telegram group not found');
  return subscription;
}

function toResponse(subscription: IntegrationSubscription) {
  return {
    id: subscription.id,
    chatTitle: subscription.destinationName ?? null,
    status: subscription.status,
    eventFilter: subscription.eventFilter,
    lastErrorCode: subscription.lastErrorCode ?? null,
    createdAt: subscription.createdAt,
    updatedAt: subscription.updatedAt,
  };
}
