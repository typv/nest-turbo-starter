import { EntityManager } from '@mikro-orm/core';
import { BadRequestException } from '@nestjs/common';
import { v7 } from 'uuid';
import type { LarkApiClient } from './lark-api.client';
import { IntegrationSubscription, WorkspaceLarkIntegration } from '../../data-access';
import {
  type ChatScope,
  listSubscriptions,
  toResponse,
} from '../integrations/chat-subscriptions';

/** Lark groups linked to a scope. Callers check access before passing one. */
export async function describeLarkGroups(em: EntityManager, scope: ChatScope) {
  const integration = await findIntegration(em, scope);
  return {
    configured: isConfigured(integration),
    enabled: integration?.enabled ?? false,
    subscriptions: await listSubscriptions(em, scope),
  };
}

/** The groups the bot is in, and which of them are linked to the scope. */
export async function listLarkChats(
  em: EntityManager,
  lark: LarkApiClient,
  scope: ChatScope,
) {
  const chats = await botChats(em, lark, scope);
  const linked = await em.find(IntegrationSubscription, scope);
  const linkedIds = new Set(linked.map((subscription) => subscription.destinationId));
  return {
    items: chats.map(({ chatId, name }) => ({
      chatId,
      name,
      linked: linkedIds.has(chatId),
    })),
  };
}

/** Links a group, or repairs it when it is linked already. */
export async function linkLarkGroup(
  em: EntityManager,
  lark: LarkApiClient,
  scope: ChatScope,
  chatId: string,
  { eventFilter, createdBy }: { eventFilter: readonly string[]; createdBy: string },
) {
  // Only trust groups that Lark confirms the bot is in, with the name Lark gives.
  const chat = (await botChats(em, lark, scope)).find((item) => item.chatId === chatId);
  if (!chat) {
    throw new BadRequestException('Add the bot to this Lark group first');
  }
  const now = new Date();
  await em.upsert(
    IntegrationSubscription,
    {
      ...scope,
      id: v7(),
      destinationId: chat.chatId,
      destinationName: chat.name,
      eventFilter: [...eventFilter],
      status: 'active',
      lastErrorCode: null,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
    {
      onConflictFields: ['channel', 'scopeType', 'scopeId', 'destinationId'],
      // The id stays the same, so reminders that chose this group keep it.
      onConflictMergeFields: ['status', 'lastErrorCode', 'destinationName', 'updatedAt'],
    },
  );
  const subscription = await em.findOneOrFail(
    IntegrationSubscription,
    { ...scope, destinationId: chat.chatId },
    { disableIdentityMap: true },
  );
  return toResponse(subscription);
}

async function botChats(em: EntityManager, lark: LarkApiClient, scope: ChatScope) {
  const integration = await findIntegration(em, scope);
  if (!integration || !isConfigured(integration)) {
    throw new BadRequestException('Set up the Lark app of this workspace first');
  }
  return lark.listBotChats(integration);
}

function findIntegration(em: EntityManager, { workspaceId }: ChatScope) {
  return em.findOne(WorkspaceLarkIntegration, { workspaceId });
}

function isConfigured(integration: WorkspaceLarkIntegration | null) {
  return Boolean(integration?.appId && integration.appSecretCiphertext);
}
