import { EntityManager, LockMode } from '@mikro-orm/core';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { RecurringTask, Workspace } from '../../data-access';
import {
  resolveWorkspaceRole,
  type WorkspaceRoleScope,
} from '../workspaces/workspace-role-scope';
import { WorkspacesService } from '../workspaces/workspaces.service';

/** Members see and complete the tasks; only owners and admins change them. */
export type RecurringTaskAction = 'complete' | 'manage';

@Injectable()
export class RecurringTasksAccess {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
  ) {}

  /** Accepts a workspace id or slug. */
  view(
    memberId: string,
    workspaceRef: string,
    notFoundMessage = `Workspace ${workspaceRef} not found`,
  ): Promise<WorkspaceRoleScope> {
    return resolveWorkspaceRole(this.em, this.workspacesService, {
      memberId,
      workspaceRef,
      notFoundMessage,
      guestMessage: 'Guests cannot access recurring tasks',
    });
  }

  async manage(
    memberId: string,
    workspaceRef: string,
    notFoundMessage?: string,
  ): Promise<WorkspaceRoleScope> {
    const scope = await this.view(memberId, workspaceRef, notFoundMessage);
    if (!scope.canManage) {
      throw new ForbiddenException('Only workspace admins can manage recurring tasks');
    }
    return scope;
  }

  async viewTask(memberId: string, id: string): Promise<RecurringTask> {
    const task = await this.em.findOne(RecurringTask, { id });
    if (!task) throw new NotFoundException(notFound(id));
    await this.view(memberId, task.workspaceId, notFound(id));
    return task;
  }

  /**
   * Locks the task, so completing it and queueing its reminder never overlap. Changes that
   * depend on the time zone lock `lockedWorkspaceId` first, as changing the zone does.
   */
  change<T>(
    memberId: string,
    id: string,
    action: RecurringTaskAction,
    apply: (tx: EntityManager, task: RecurringTask) => Promise<T>,
    lockedWorkspaceId?: string,
  ): Promise<T> {
    return this.em.transactional(async (tx) => {
      if (lockedWorkspaceId) {
        await tx.findOneOrFail(
          Workspace,
          { id: lockedWorkspaceId },
          { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
        );
      }
      const task = await tx.findOne(
        RecurringTask,
        { id },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (!task) throw new NotFoundException(notFound(id));
      if (action === 'manage')
        await this.manage(memberId, task.workspaceId, notFound(id));
      else await this.view(memberId, task.workspaceId, notFound(id));
      return apply(tx, task);
    });
  }
}

const notFound = (id: string) => `Recurring task ${id} not found`;
