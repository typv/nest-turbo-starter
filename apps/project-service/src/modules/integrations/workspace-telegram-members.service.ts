import { EntityManager } from '@mikro-orm/core';
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type { UpdateTelegramMembersDto } from './dto/update-telegram-members.dto';
import { Member, WorkspaceMember, WorkspaceTelegramMember } from '../../data-access';
import { resolveWorkspaceRole } from '../workspaces/workspace-role-scope';
import { WorkspacesService } from '../workspaces/workspaces.service';

/** Telegram usernames of workspace members, kept by its owner and admins. */
@Injectable()
export class WorkspaceTelegramMembersService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async list(workspaceRef: string, actorId: string) {
    const workspaceId = await this.resolveWorkspaceId(workspaceRef, actorId);
    const [memberships, accounts] = await Promise.all([
      this.em.find(WorkspaceMember, { workspaceId }),
      this.em.find(WorkspaceTelegramMember, { workspaceId }),
    ]);
    const members = await this.em.find(
      Member,
      { id: { $in: memberships.map((membership) => membership.memberId) } },
      { orderBy: { name: 'ASC', id: 'ASC' } },
    );
    const usernames = new Map(accounts.map((item) => [item.memberId, item.username]));
    return {
      members: members.map(({ id, name, email }) => ({
        id,
        name,
        email,
        username: usernames.get(id) ?? '',
      })),
    };
  }

  /** Changes the listed members only. */
  async update(workspaceRef: string, dto: UpdateTelegramMembersDto, actorId: string) {
    const workspaceId = await this.resolveWorkspaceId(workspaceRef, actorId);
    const memberIds = dto.members.map((member) => member.memberId);
    await this.em.transactional(async (tx) => {
      const count = await tx.count(WorkspaceMember, {
        workspaceId,
        memberId: { $in: memberIds },
      });
      if (count !== memberIds.length) {
        throw new BadRequestException('Usernames may only belong to workspace members');
      }
      await tx.nativeDelete(WorkspaceTelegramMember, {
        workspaceId,
        memberId: { $in: memberIds },
      });
      const others = await tx.find(WorkspaceTelegramMember, { workspaceId });
      const given = dto.members.filter((member) => member.username);
      // Telegram ignores case.
      const names = [...others, ...given].map(({ username }) => username.toLowerCase());
      if (new Set(names).size !== names.length) {
        throw new BadRequestException(
          'A Telegram username can only belong to one member',
        );
      }
      for (const { memberId, username } of given) {
        tx.persist(new WorkspaceTelegramMember({ workspaceId, memberId, username }));
      }
    });
    return this.list(workspaceId, actorId);
  }

  private async resolveWorkspaceId(workspaceRef: string, memberId: string) {
    const forbidden = 'Only workspace admins can manage Telegram usernames';
    const { workspace, canManage } = await resolveWorkspaceRole(
      this.em,
      this.workspacesService,
      {
        memberId,
        workspaceRef,
        notFoundMessage: `Workspace ${workspaceRef} not found`,
        guestMessage: forbidden,
      },
    );
    if (!canManage) throw new ForbiddenException(forbidden);
    return workspace.id;
  }
}
