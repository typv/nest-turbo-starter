import { EntityManager } from '@mikro-orm/core';
import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import type { IntegrationLinkCodeService } from './integration-link-code.service';
import { cancelPendingDeliveries } from './integration-subscription-state';
import {
  type IntegrationChannel,
  type IntegrationScopeType,
  IntegrationSubscription,
} from '../../data-access';

const LINK_CODES_PER_HOUR = 10;

/** Where chat groups are linked. Callers check access before passing one. */
export interface ChatScope {
  channel: IntegrationChannel;
  workspaceId: string;
  scopeType: IntegrationScopeType;
  scopeId: string;
}

export async function listSubscriptions(em: EntityManager, scope: ChatScope) {
  const subscriptions = await em.find(
    IntegrationSubscription,
    { channel: scope.channel, scopeType: scope.scopeType, scopeId: scope.scopeId },
    { orderBy: { createdAt: 'ASC' } },
  );
  return subscriptions.map(toResponse);
}

export async function createTelegramLinkCode(
  linkCodes: IntegrationLinkCodeService,
  scope: ChatScope,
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
  return linkCodes.create({ ...scope, createdBy });
}

export function updateSubscription(
  em: EntityManager,
  scope: ChatScope,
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

export async function removeSubscription(
  em: EntityManager,
  scope: ChatScope,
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
  scope: ChatScope,
  subscriptionId: string,
) {
  const subscription = await em.findOne(IntegrationSubscription, {
    id: subscriptionId,
    ...scope,
  });
  if (!subscription) throw new NotFoundException('Group not found');
  return subscription;
}

export function toResponse(subscription: IntegrationSubscription) {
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
