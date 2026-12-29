import {
  ExecuteLarkCommandRequest,
  ExecuteLarkCommandResponse,
  LarkCommandErrorCode,
  ListLarkCommandChannelsResponse,
} from '@app/common';
import { EntityManager, UniqueConstraintViolationException } from '@mikro-orm/core';
import { HttpException, Injectable } from '@nestjs/common';
import {
  Issue,
  LarkCommandReceipt,
  Member,
  Team,
  Workspace,
  WorkspaceLarkIntegration,
  WorkspaceLarkMember,
} from '../../data-access';
import { IssuesService } from '../issues/issues.service';

const MAX_TITLE_LENGTH = 255;

class LarkCommandRejection extends Error {
  readonly code: LarkCommandErrorCode;

  constructor(code: LarkCommandErrorCode) {
    super(code);
    this.code = code;
  }
}

/** Runs commands typed in a workspace's Lark group as the Circle member who typed them. */
@Injectable()
export class LarkCommandService {
  constructor(
    private readonly em: EntityManager,
    private readonly issuesService: IssuesService,
  ) {}

  async listChannels(): Promise<ListLarkCommandChannelsResponse> {
    const integrations = await this.em.find(WorkspaceLarkIntegration, { enabled: true });
    return {
      channels: integrations.map((integration) => ({
        workspaceId: integration.workspaceId,
        appId: integration.appId,
        appSecretCiphertext: integration.appSecretCiphertext,
        domain: integration.domain,
        groupChatId: integration.groupChatId,
      })),
    };
  }

  async execute(request: ExecuteLarkCommandRequest): Promise<ExecuteLarkCommandResponse> {
    try {
      return await this.em.transactional(async (tx) => {
        // Same transaction as the change: a redelivered message waits here, then fails the key.
        await tx.insert(LarkCommandReceipt, {
          messageId: request.messageId,
          workspaceId: request.workspaceId,
          createdAt: new Date(),
        });
        return this.run(tx, request);
      });
    } catch (error) {
      if (error instanceof LarkCommandRejection) {
        return { status: 'rejected', errorCode: error.code };
      }
      // The issue rules refused it (for example, no access to the team).
      if (error instanceof HttpException && error.getStatus() < 500) {
        return { status: 'rejected', errorCode: 'not_allowed' };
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

  private async run(
    em: EntityManager,
    request: ExecuteLarkCommandRequest,
  ): Promise<ExecuteLarkCommandResponse> {
    const integration = await em.findOne(WorkspaceLarkIntegration, {
      workspaceId: request.workspaceId,
      groupChatId: request.groupChatId,
      enabled: true,
    });
    if (!integration) throw new LarkCommandRejection('integration_unavailable');

    const actorId = await this.findMemberId(
      em,
      request.workspaceId,
      request.senderOpenId,
    );
    if (!actorId) throw new LarkCommandRejection('sender_not_linked');

    const assigneeId = request.assigneeOpenId
      ? await this.findMemberId(em, request.workspaceId, request.assigneeOpenId)
      : undefined;
    if (request.assigneeOpenId && !assigneeId) {
      throw new LarkCommandRejection('assignee_not_linked');
    }

    const issue =
      request.action === 'assign'
        ? await this.assign(em, request, actorId, assigneeId)
        : await this.create(em, request, integration, actorId, assigneeId);
    return this.toResponse(em, request.workspaceId, issue.identifier);
  }

  private async create(
    em: EntityManager,
    request: ExecuteLarkCommandRequest,
    integration: WorkspaceLarkIntegration,
    actorId: string,
    assigneeId?: string,
  ) {
    const title = request.title?.trim() ?? '';
    if (!title || title.length > MAX_TITLE_LENGTH) {
      throw new LarkCommandRejection('invalid_title');
    }
    const team = integration.defaultTeamId
      ? await em.findOne(Team, {
          id: integration.defaultTeamId,
          workspaceId: request.workspaceId,
        })
      : null;
    if (!team) throw new LarkCommandRejection('default_team_missing');

    return this.issuesService.create(
      { title, description: request.description?.trim(), teamId: team.id, assigneeId },
      actorId,
      // The bot's reply already mentions the assignee in the same group.
      { skipLarkAssignmentMessage: true },
    );
  }

  private async assign(
    em: EntityManager,
    request: ExecuteLarkCommandRequest,
    actorId: string,
    assigneeId?: string,
  ) {
    if (!assigneeId) throw new LarkCommandRejection('assignee_not_linked');
    const issue = await em.findOne(Issue, {
      identifier: request.issueIdentifier?.trim().toUpperCase() ?? '',
    });
    // A group only reaches issues of its own workspace, whatever else the sender can access.
    const team = issue
      ? await em.findOne(Team, { id: issue.teamId, workspaceId: request.workspaceId })
      : null;
    if (!issue || !team) throw new LarkCommandRejection('issue_not_found');
    if (issue.assigneeId === assigneeId) {
      throw new LarkCommandRejection('already_assigned');
    }
    return this.issuesService.update(issue.identifier, { assigneeId }, actorId, {
      skipLarkAssignmentMessage: true,
    });
  }

  private async findMemberId(em: EntityManager, workspaceId: string, openId: string) {
    const mapping = await em.findOne(WorkspaceLarkMember, { workspaceId, openId });
    return mapping?.memberId;
  }

  private async toResponse(
    em: EntityManager,
    workspaceId: string,
    identifier: string,
  ): Promise<ExecuteLarkCommandResponse> {
    const [issue, workspace] = await Promise.all([
      em.findOneOrFail(Issue, { identifier }),
      em.findOneOrFail(Workspace, { id: workspaceId }),
    ]);
    const [assignee, mapping] = issue.assigneeId
      ? await Promise.all([
          em.findOne(Member, { id: issue.assigneeId }),
          em.findOne(WorkspaceLarkMember, { workspaceId, memberId: issue.assigneeId }),
        ])
      : [null, null];
    const frontendUrl = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '') ?? '';
    return {
      status: 'ok',
      issueIdentifier: issue.identifier,
      issueTitle: issue.title,
      issueUrl: `${frontendUrl}/${encodeURIComponent(workspace.slug)}/issue/${encodeURIComponent(issue.identifier)}`,
      assigneeName: assignee?.name,
      assigneeOpenId: mapping?.openId,
    };
  }
}
