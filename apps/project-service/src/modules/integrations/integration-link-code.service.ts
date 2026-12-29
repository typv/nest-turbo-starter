import {
  ConsumeIntegrationLinkCodeRequest,
  ConsumeIntegrationLinkCodeResponse,
} from '@app/common';
import { EntityManager, LockMode } from '@mikro-orm/core';
import { Injectable } from '@nestjs/common';
import { createHash, randomInt } from 'node:crypto';
import { DEFAULT_EVENT_FILTERS } from './integration-event-catalog';
import {
  IntegrationChannel,
  IntegrationLinkCode,
  IntegrationScopeType,
  IntegrationSubscription,
  Project,
  Workspace,
} from '../../data-access';

/** Unambiguous alphabet: no 0/O, 1/I/L. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
export const LINK_CODE_TTL_MS = 10 * 60 * 1000;
const INVALID_CODE = 'invalid_or_expired_code';
const MAX_DESTINATION_NAME_LENGTH = 255;

export function normalizeLinkCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]/g, '');
}

export function hashLinkCode(code: string): string {
  return createHash('sha256').update(normalizeLinkCode(code)).digest('hex');
}

export function generateLinkCode(): string {
  return Array.from(
    { length: CODE_LENGTH },
    () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
  ).join('');
}

export interface CreateLinkCodeInput {
  workspaceId: string;
  scopeType: IntegrationScopeType;
  scopeId: string;
  channel: IntegrationChannel;
  createdBy: string;
}

@Injectable()
export class IntegrationLinkCodeService {
  constructor(private readonly em: EntityManager) {}

  /** Returns the plaintext code once; only its hash is stored. */
  async create(input: CreateLinkCodeInput): Promise<{ code: string; expiresAt: Date }> {
    const code = generateLinkCode();
    const expiresAt = new Date(Date.now() + LINK_CODE_TTL_MS);
    this.em.persist(
      new IntegrationLinkCode({
        codeHash: hashLinkCode(code),
        workspaceId: input.workspaceId,
        scopeType: input.scopeType,
        scopeId: input.scopeId,
        channel: input.channel,
        expiresAt,
        createdBy: input.createdBy,
      }),
    );
    await this.em.flush();
    return { code, expiresAt };
  }

  async countRecent(
    scopeType: IntegrationScopeType,
    scopeId: string,
    since: Date,
  ): Promise<number> {
    return this.em.count(IntegrationLinkCode, {
      scopeType,
      scopeId,
      createdAt: { $gte: since },
    });
  }

  /**
   * Binds the chat that posted the code to the code's project or workspace. Idempotent for a
   * re-delivered chat update: a used code reports the generic invalid error.
   */
  async consume(
    request: ConsumeIntegrationLinkCodeRequest,
  ): Promise<ConsumeIntegrationLinkCodeResponse> {
    const destinationId = request.destinationId?.trim();
    if (!request.code || !destinationId || !request.channel) {
      return { success: false, errorCode: INVALID_CODE };
    }
    const destinationName =
      request.destinationName?.trim().slice(0, MAX_DESTINATION_NAME_LENGTH) || null;

    return this.em.transactional(async (tx) => {
      const linkCode = await tx.findOne(
        IntegrationLinkCode,
        {
          codeHash: hashLinkCode(request.code),
          channel: request.channel as IntegrationChannel,
          expiresAt: { $gt: new Date() },
        },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!linkCode) return { success: false, errorCode: INVALID_CODE };

      const { scopeType } = linkCode;
      const scope =
        scopeType === 'workspace'
          ? await tx.findOne(Workspace, { id: linkCode.scopeId })
          : await tx.findOne(Project, { id: linkCode.scopeId });
      if (!scope) return { success: false, errorCode: INVALID_CODE };

      const existing = await tx.findOne(IntegrationSubscription, {
        channel: linkCode.channel,
        scopeType: linkCode.scopeType,
        scopeId: linkCode.scopeId,
        destinationId,
      });
      if (linkCode.usedAt) {
        // A replayed command (e.g. the bot restarted before confirming the update) for a
        // group this code already linked succeeds again; anyone else gets the generic error.
        return existing?.status === 'active'
          ? { success: true, scopeName: scope.name, scopeType }
          : { success: false, errorCode: INVALID_CODE };
      }

      linkCode.usedAt = new Date();
      if (existing) {
        existing.status = 'active';
        existing.lastErrorCode = null;
        existing.destinationName = destinationName ?? existing.destinationName;
      } else {
        tx.persist(
          new IntegrationSubscription({
            workspaceId: linkCode.workspaceId,
            scopeType: linkCode.scopeType,
            scopeId: linkCode.scopeId,
            channel: linkCode.channel,
            destinationId,
            destinationName,
            eventFilter: [...DEFAULT_EVENT_FILTERS[scopeType]],
            createdBy: linkCode.createdBy,
          }),
        );
      }
      return { success: true, scopeName: scope.name, scopeType };
    });
  }
}
