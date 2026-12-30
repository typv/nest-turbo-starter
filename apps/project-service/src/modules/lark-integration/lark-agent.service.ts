import {
  BeginLarkAgentTurnRequest,
  BeginLarkAgentTurnResponse,
  LarkAgentErrorCode,
} from '@app/common';
import { EntityManager, UniqueConstraintViolationException } from '@mikro-orm/core';
import { Injectable } from '@nestjs/common';
import { readAgentConfig } from './lark-agent-config.service';
import { workspaceWebUrl } from './workspace-web-url';
import {
  LarkCommandReceipt,
  Member,
  Team,
  Workspace,
  WorkspaceLarkIntegration,
  WorkspaceLarkMember,
  WorkspaceMember,
} from '../../data-access';
import { signAgentToken } from '../auth/agent-token';

const DAY_MS = 24 * 60 * 60 * 1000;

class LarkAgentRejection extends Error {
  readonly code: LarkAgentErrorCode;

  constructor(code: LarkAgentErrorCode) {
    super(code);
    this.code = code;
  }
}

/** Lets the Lark agent act for the member who wrote a message, in that group's workspace only. */
@Injectable()
export class LarkAgentService {
  constructor(private readonly em: EntityManager) {}

  async beginTurn(
    request: BeginLarkAgentTurnRequest,
  ): Promise<BeginLarkAgentTurnResponse> {
    try {
      return await this.em.transactional(async (tx) => {
        await tx.insert(LarkCommandReceipt, {
          messageId: request.messageId,
          workspaceId: request.workspaceId,
          createdAt: new Date(),
        });
        // A refusal rolls the receipt back, so the message can still run as a plain command.
        return this.describeTurn(tx, request);
      });
    } catch (error) {
      if (error instanceof LarkAgentRejection) {
        return { status: 'rejected', errorCode: error.code };
      }
      if (
        error instanceof UniqueConstraintViolationException &&
        (await this.em.fork().count(LarkCommandReceipt, { messageId: request.messageId }))
      ) {
        return { status: 'duplicate' };
      }
      throw error;
    }
  }

  private async describeTurn(
    em: EntityManager,
    request: BeginLarkAgentTurnRequest,
  ): Promise<BeginLarkAgentTurnResponse> {
    const { workspaceId } = request;
    const integration = await em.findOne(WorkspaceLarkIntegration, {
      workspaceId,
      groupChatId: request.groupChatId,
      enabled: true,
    });
    if (!integration) throw new LarkAgentRejection('integration_unavailable');
    if (!integration.agentEnabled) throw new LarkAgentRejection('agent_disabled');

    const [links, memberships, turnsToday, workspace, config, team] = await Promise.all([
      em.find(WorkspaceLarkMember, { workspaceId }),
      em.find(WorkspaceMember, { workspaceId }),
      em.count(LarkCommandReceipt, {
        workspaceId,
        createdAt: { $gt: new Date(Date.now() - DAY_MS) },
      }),
      em.findOneOrFail(Workspace, { id: workspaceId }),
      readAgentConfig(em, workspaceId),
      integration.defaultTeamId
        ? em.findOne(Team, { id: integration.defaultTeamId, workspaceId })
        : null,
    ]);

    const senderId = links.find((link) => link.openId === request.senderOpenId)?.memberId;
    if (!senderId) throw new LarkAgentRejection('sender_not_linked');
    // A Lark link can outlive the membership.
    const memberIds = new Set(memberships.map((membership) => membership.memberId));
    if (!memberIds.has(senderId)) throw new LarkAgentRejection('not_allowed');
    // The receipt of this message is already counted.
    if (turnsToday > request.dailyLimit) {
      throw new LarkAgentRejection('agent_daily_limit');
    }

    const linked = links.filter((link) => memberIds.has(link.memberId));
    const members = await em.find(Member, {
      id: { $in: linked.map((link) => link.memberId) },
    });
    const nameById = new Map(members.map((member) => [member.id, member.name]));

    return {
      status: 'ok',
      accessToken: signAgentToken({ memberId: senderId, workspaceId }),
      memberId: senderId,
      memberName: nameById.get(senderId),
      workspaceUrl: workspaceWebUrl(workspace),
      defaultTeamId: team?.id,
      defaultTeamName: team?.name,
      members: linked.map((link) => ({
        memberId: link.memberId,
        name: nameById.get(link.memberId) ?? '',
        openId: link.openId,
      })),
      agentConfigJson: JSON.stringify(config),
    };
  }
}
