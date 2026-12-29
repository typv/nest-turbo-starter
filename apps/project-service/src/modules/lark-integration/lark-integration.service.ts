import {
  ClaimIssueAssignmentNotificationsRequest,
  IssueAssignmentDelivery,
} from '@app/common';
import { decryptSecret, encryptSecret } from '@app/common';
import { EntityManager, LockMode } from '@mikro-orm/core';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { v7 } from 'uuid';
import {
  acknowledgeAssignmentDelivery,
  failAssignmentDelivery,
  resolveAssignmentDelivery,
} from './assignment-delivery';
import { UpdateLarkIntegrationDto } from './dto/update-lark-integration.dto';
import {
  IssueAssignmentOutbox,
  Member,
  Team,
  Workspace,
  WorkspaceLarkIntegration,
  WorkspaceLarkMember,
  WorkspaceMember,
} from '../../data-access';
import { canManageWorkspaceRole } from '../access-control';

const DEFAULT_LARK_DOMAIN = 'https://open.larksuite.com';

@Injectable()
export class LarkIntegrationService {
  constructor(private readonly em: EntityManager) {}

  private async resolveManagedWorkspace(workspaceIdOrSlug: string, actorId: string) {
    const workspace = await this.em.findOne(Workspace, {
      $or: [{ id: workspaceIdOrSlug }, { slug: workspaceIdOrSlug }],
    });
    if (!workspace) throw new NotFoundException('Workspace not found');

    const membership = await this.em.findOne(WorkspaceMember, {
      workspaceId: workspace.id,
      memberId: actorId,
    });
    if (workspace.ownerId !== actorId && !canManageWorkspaceRole(membership?.role)) {
      throw new NotFoundException('Workspace not found');
    }
    return workspace;
  }

  async get(workspaceIdOrSlug: string, actorId: string) {
    const workspace = await this.resolveManagedWorkspace(workspaceIdOrSlug, actorId);
    const [
      integration,
      memberships,
      mappingRows,
      teams,
      pendingDeliveries,
      needsConfiguration,
      failedDeliveries,
    ] = await Promise.all([
      this.em.findOne(WorkspaceLarkIntegration, { workspaceId: workspace.id }),
      this.em.find(WorkspaceMember, { workspaceId: workspace.id }),
      this.em.find(WorkspaceLarkMember, { workspaceId: workspace.id }),
      this.em.find(Team, { workspaceId: workspace.id }, { orderBy: { name: 'ASC' } }),
      this.em.count(IssueAssignmentOutbox, {
        workspaceId: workspace.id,
        status: 'pending',
      }),
      this.em.count(IssueAssignmentOutbox, {
        workspaceId: workspace.id,
        status: 'needs_config',
      }),
      this.em.count(IssueAssignmentOutbox, {
        workspaceId: workspace.id,
        status: 'failed',
      }),
    ]);
    const members = memberships.length
      ? await this.em.find(Member, {
          id: { $in: memberships.map((membership) => membership.memberId) },
        })
      : [];
    const mappingByMember = new Map(mappingRows.map((row) => [row.memberId, row.openId]));

    return {
      configured: Boolean(integration),
      enabled: integration?.enabled ?? false,
      agentEnabled: integration?.agentEnabled ?? false,
      appId: integration?.appId ?? '',
      domain: integration?.domain ?? DEFAULT_LARK_DOMAIN,
      groupChatId: integration?.groupChatId ?? '',
      appSecretConfigured: Boolean(integration?.appSecretCiphertext),
      defaultTeamId: integration?.defaultTeamId ?? '',
      teams: teams.map((team) => ({ id: team.id, name: team.name })),
      members: members.map((member) => ({
        id: member.id,
        name: member.name,
        email: member.email,
        openId: mappingByMember.get(member.id) ?? '',
      })),
      pendingDeliveries,
      needsConfiguration,
      failedDeliveries,
    };
  }

  async update(
    workspaceIdOrSlug: string,
    actorId: string,
    dto: UpdateLarkIntegrationDto,
  ) {
    const workspace = await this.resolveManagedWorkspace(workspaceIdOrSlug, actorId);
    const openIds = dto.memberMappings
      ?.map((mapping) => mapping.openId.trim())
      .filter(Boolean);
    if (openIds && new Set(openIds).size !== openIds.length) {
      throw new BadRequestException('A Lark user can only be mapped once per workspace');
    }
    if (dto.defaultTeamId) {
      const team = await this.em.findOne(Team, {
        id: dto.defaultTeamId,
        workspaceId: workspace.id,
      });
      if (!team) {
        throw new BadRequestException('The default team must belong to this workspace');
      }
    }

    await this.em.transactional(async (tx) => {
      let integration = await tx.findOne(WorkspaceLarkIntegration, {
        workspaceId: workspace.id,
      });
      if (!integration) {
        integration = new WorkspaceLarkIntegration({
          id: v7(),
          workspaceId: workspace.id,
          appId: dto.appId?.trim() ?? '',
          appSecretCiphertext: dto.appSecret ? encryptSecret(dto.appSecret) : '',
          domain: dto.domain ?? DEFAULT_LARK_DOMAIN,
          groupChatId: dto.groupChatId?.trim() ?? '',
          enabled: false,
        });
      } else {
        if (dto.appId !== undefined) integration.appId = dto.appId.trim();
        if (dto.appSecret) integration.appSecretCiphertext = encryptSecret(dto.appSecret);
        if (dto.domain !== undefined) integration.domain = dto.domain;
        if (dto.groupChatId !== undefined)
          integration.groupChatId = dto.groupChatId.trim();
      }

      if (dto.enabled === true) {
        if (
          !integration.appId ||
          !integration.appSecretCiphertext ||
          !integration.groupChatId
        ) {
          throw new BadRequestException(
            'App ID, App Secret, and group chat ID are required before enabling Lark notifications',
          );
        }
      }
      if (dto.enabled !== undefined) integration.enabled = dto.enabled;
      if (dto.agentEnabled !== undefined) integration.agentEnabled = dto.agentEnabled;
      if (dto.defaultTeamId !== undefined) {
        integration.defaultTeamId = dto.defaultTeamId || null;
      }
      tx.persist(integration);

      if (dto.memberMappings !== undefined) {
        const requestedIds = dto.memberMappings.map((mapping) => mapping.memberId);
        const workspaceMembers = requestedIds.length
          ? await tx.find(WorkspaceMember, {
              workspaceId: workspace.id,
              memberId: { $in: requestedIds },
            })
          : [];
        if (workspaceMembers.length !== new Set(requestedIds).size) {
          throw new BadRequestException(
            'Lark mappings may only reference workspace members',
          );
        }

        await tx.nativeDelete(WorkspaceLarkMember, { workspaceId: workspace.id });
        for (const mapping of dto.memberMappings) {
          const openId = mapping.openId.trim();
          if (!openId) continue;
          tx.persist(
            new WorkspaceLarkMember({
              id: v7(),
              workspaceId: workspace.id,
              memberId: mapping.memberId,
              openId,
            }),
          );
        }
      }

      // Re-queue previously failed notifications after workspace configuration is changed.
      await tx.nativeUpdate(
        IssueAssignmentOutbox,
        { workspaceId: workspace.id, status: { $in: ['failed', 'needs_config'] } },
        {
          status: 'pending',
          attempts: 0,
          nextAttemptAt: null,
          leaseUntil: null,
          leaseOwner: null,
          lastErrorCode: null,
        },
      );
      await tx.flush();
    });

    return this.get(workspace.id, actorId);
  }

  async claimDeliveries(request: ClaimIssueAssignmentNotificationsRequest) {
    const workerId = request.workerId?.trim();
    if (!workerId) throw new BadRequestException('workerId is required');
    const limit = Math.max(1, Math.min(Number(request.limit) || 5, 20));
    const leaseSeconds = Math.max(15, Math.min(Number(request.leaseSeconds) || 60, 300));

    return this.em.transactional(async (tx) => {
      const now = new Date();
      const events = await tx.find(
        IssueAssignmentOutbox,
        {
          status: 'pending',
          $and: [
            { $or: [{ nextAttemptAt: null }, { nextAttemptAt: { $lte: now } }] },
            { $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }] },
          ],
        },
        {
          orderBy: { createdAt: 'ASC' },
          limit,
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      const workspaceIds = [...new Set(events.map((event) => event.workspaceId))];
      const assigneeIds = [...new Set(events.map((event) => event.assigneeId))];
      const [integrations, mappings, assignees] = events.length
        ? await Promise.all([
            tx.find(WorkspaceLarkIntegration, {
              workspaceId: { $in: workspaceIds },
              enabled: true,
            }),
            tx.find(WorkspaceLarkMember, {
              workspaceId: { $in: workspaceIds },
              memberId: { $in: assigneeIds },
            }),
            tx.find(Member, { id: { $in: assigneeIds } }),
          ])
        : [[], [], []];
      const integrationByWorkspace = new Map(
        integrations.map((integration) => [integration.workspaceId, integration]),
      );
      const mappingByWorkspaceMember = new Map(
        mappings.map((mapping) => [
          `${mapping.workspaceId}:${mapping.memberId}`,
          mapping,
        ]),
      );
      const assigneeById = new Map(assignees.map((assignee) => [assignee.id, assignee]));
      const deliveries: IssueAssignmentDelivery[] = [];

      for (const event of events) {
        const integration = integrationByWorkspace.get(event.workspaceId);
        const mapping = mappingByWorkspaceMember.get(
          `${event.workspaceId}:${event.assigneeId}`,
        );
        const assignee = assigneeById.get(event.assigneeId);
        const resolution = resolveAssignmentDelivery(
          event,
          integration,
          mapping,
          assignee,
        );
        if (resolution.kind === 'needs_config') {
          event.status = 'needs_config';
          event.lastErrorCode = resolution.errorCode;
          event.leaseUntil = null;
          event.leaseOwner = null;
          continue;
        }

        event.attempts += 1;
        event.leaseOwner = workerId;
        event.leaseUntil = new Date(now.getTime() + leaseSeconds * 1000);
        event.lastErrorCode = null;
        deliveries.push(resolution.delivery);
      }

      await tx.flush();
      return { deliveries };
    });
  }

  async acknowledgeDelivery(id: string, workerId: string) {
    const event = await this.em.findOne(IssueAssignmentOutbox, {
      id,
      status: 'pending',
      leaseOwner: workerId,
    });
    if (!event) return { success: false };
    acknowledgeAssignmentDelivery(event);
    await this.em.flush();
    return { success: true };
  }

  async failDelivery(
    id: string,
    workerId: string,
    errorCode: string,
    retryable: boolean,
  ) {
    const event = await this.em.findOne(IssueAssignmentOutbox, {
      id,
      status: 'pending',
      leaseOwner: workerId,
    });
    if (!event) return { success: false };
    failAssignmentDelivery(event, errorCode, retryable);
    await this.em.flush();
    return { success: true };
  }

  /**
   * Reads message history of the workspace's configured Lark group so an issue
   * can be created from it (one ticked message → one issue).
   *
   * Requires the Lark app to hold `im:message:readonly` (or `im:message`) and
   * to be a member of the group. Returns the newest messages last.
   */
  async listMessages(
    workspaceIdOrSlug: string,
    actorId: string,
    options: { startTime?: number; endTime?: number; pageSize?: number } = {},
  ) {
    const workspace = await this.resolveManagedWorkspace(workspaceIdOrSlug, actorId);
    const integration = await this.em.findOne(WorkspaceLarkIntegration, {
      workspaceId: workspace.id,
    });
    if (!integration) throw new NotFoundException('Lark integration not configured');

    const secret = this.getDecryptedAppSecret(integration.appSecretCiphertext);
    const token = await this.fetchTenantToken(
      integration.domain,
      integration.appId,
      secret,
    );

    const pageSize = Math.min(Math.max(options.pageSize ?? 50, 1), 50);
    const nowSeconds = Math.floor(Date.now() / 1000);
    const endTime = options.endTime ?? nowSeconds;
    // Lark requires start_time only when end_time is given; default to last 72h.
    const startTime = options.startTime ?? endTime - 72 * 3600;

    const url = new URL(`${integration.domain}/open-apis/im/v1/messages`);
    url.searchParams.set('container_id_type', 'chat');
    url.searchParams.set('container_id', integration.groupChatId);
    url.searchParams.set('start_time', String(Math.floor(startTime)));
    url.searchParams.set('end_time', String(Math.floor(endTime)));
    url.searchParams.set('sort_type', 'ByCreateTimeDesc');
    url.searchParams.set('page_size', String(pageSize));

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    });
    const payload = (await res.json().catch(() => null)) as {
      code?: number;
      msg?: string;
      data?: { items?: any[]; has_more?: boolean };
    } | null;
    if (!res.ok || !payload || payload.code !== 0) {
      const code = payload?.code ?? res.status;
      throw new BadRequestException(
        `Lark message history unavailable (code ${code}). Check the app has im:message:readonly and is in the group.`,
      );
    }

    const items = [...(payload.data?.items ?? [])].reverse();
    return {
      chatId: integration.groupChatId,
      hasMore: Boolean(payload.data?.has_more),
      messages: items.map((item) => ({
        id: String(item.message_id ?? ''),
        msgType: String(item.msg_type ?? ''),
        senderId: String(item.sender?.id ?? ''),
        senderType: String(item.sender?.sender_type ?? ''),
        createTime: Number(item.create_time ?? 0),
        text: extractLarkText(item),
      })),
    };
  }

  private async fetchTenantToken(domain: string, appId: string, appSecret: string) {
    const res = await fetch(`${domain}/open-apis/auth/v3/tenant_access_token/internal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => null)) as {
      code?: number;
      tenant_access_token?: string;
      msg?: string;
    } | null;
    if (!res.ok || !data || data.code !== 0 || !data.tenant_access_token) {
      throw new BadRequestException(
        `Lark auth failed (${data?.code ?? res.status}): check App ID / App Secret.`,
      );
    }
    return data.tenant_access_token;
  }

  getDecryptedAppSecret(ciphertext: string) {
    return decryptSecret(ciphertext);
  }
}

/** Flattens a Lark message body into plain text (text / post / interactive fallback). */
function extractLarkText(item: any): string {
  const raw = item?.body?.content;
  if (typeof raw !== 'string') {
    if (item?.body?.content && typeof item.body.content === 'object') {
      return JSON.stringify(item.body.content).slice(0, 2000);
    }
    return item?.msg_type ? `[${item.msg_type}]` : '';
  }
  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return raw.slice(0, 2000);
  }
  if (typeof parsed?.text === 'string') return parsed.text;
  // Rich text ("post"): { title, content: [[{ tag: 'text', text }]] } (locale keyed or flat)
  const post = parsed?.content ?? parsed;
  const collect = (node: any): string[] => {
    if (!node) return [];
    if (Array.isArray(node)) return node.flatMap(collect);
    if (typeof node === 'string') return [node];
    const parts: string[] = [];
    if (typeof node.text === 'string') parts.push(node.text);
    if (node.title) parts.push(String(node.title));
    if (node.href) parts.push(String(node.href));
    return parts.length ? parts : collect(node.content);
  };
  const text = collect(post).join(' ').replace(/\s+/g, ' ').trim();
  return text || `[${item.msg_type}]`;
}
