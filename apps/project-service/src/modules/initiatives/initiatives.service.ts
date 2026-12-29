import { EntityManager, LockMode } from '@mikro-orm/core';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v7 } from 'uuid';
import {
  CreateInitiativeDto,
  CreateInitiativeUpdateDto,
  UpdateInitiativeDto,
  UpdateInitiativeUpdateDto,
} from './dto/initiative.dto';
import {
  buildInitiativeHierarchySummaries,
  findInitiativeHierarchyViolation,
  InitiativeHierarchySummary,
} from './initiative-hierarchy';
import { deriveInitiativeProgress } from './initiative-progress';
import {
  areProjectTeamsInInitiativeWorkspace,
  isProjectInInitiativeWorkspace,
} from './initiative-scope';
import {
  Initiative,
  InitiativeActivity,
  InitiativeHierarchy,
  InitiativeUpdate,
  Label,
  LabelGroup,
  Member,
  Project,
  ProjectTeam,
  Team,
  toSafeMember,
  Workspace,
  WorkspaceMember,
} from '../../data-access';
import { canManageWorkspaceRole } from '../access-control';
import { assertMutuallyExclusiveLabelSelection } from '../labels/label-rules';
import { requireWorkspaceSelection } from '../workspaces/workspace-selection';
import { WorkspacesService } from '../workspaces/workspaces.service';

const HEALTH_DATA: Record<
  string,
  { id: string; name: string; color: string; description: string }
> = {
  'no-update': {
    id: 'no-update',
    name: 'No Update',
    color: '#8f9299',
    description: 'The project has not been updated in the last 30 days.',
  },
  'off-track': {
    id: 'off-track',
    name: 'Off Track',
    color: '#eb5757',
    description: 'The project is not on track and may be delayed.',
  },
  'on-track': {
    id: 'on-track',
    name: 'On Track',
    color: '#4cb782',
    description: 'The project is on track and on schedule.',
  },
  'at-risk': {
    id: 'at-risk',
    name: 'At Risk',
    color: '#f2c94c',
    description: 'The project is at risk and may be delayed.',
  },
};

const PRIORITY_DATA: Record<string, { id: string; name: string }> = {
  'no-priority': { id: 'no-priority', name: 'No priority' },
  urgent: { id: 'urgent', name: 'Urgent' },
  high: { id: 'high', name: 'High' },
  medium: { id: 'medium', name: 'Medium' },
  low: { id: 'low', name: 'Low' },
};

@Injectable()
export class InitiativesService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspacesService: WorkspacesService,
  ) {}

  private async getWorkspaceMembers(workspaceIds: string[]) {
    if (workspaceIds.length === 0) return new Map<string, any>();
    const memberships = await this.em.find(WorkspaceMember, {
      workspaceId: { $in: workspaceIds },
    });
    const memberIds = [...new Set(memberships.map((membership) => membership.memberId))];
    const members = await this.em.find(Member, { id: { $in: memberIds } });
    return new Map(members.map((member) => [member.id, toSafeMember(member)]));
  }

  private transformInitiative(
    initiative: Initiative,
    membersMap: Map<string, any>,
    projects: Project[],
    allProjects: Project[],
    hierarchy: InitiativeHierarchySummary,
    activities: InitiativeActivity[],
    labels: Label[],
    updates: InitiativeUpdate[],
  ) {
    const owner = initiative.ownerId ? membersMap.get(initiative.ownerId) : undefined;
    const health = HEALTH_DATA[initiative.healthId] || HEALTH_DATA['on-track'];
    const priority = PRIORITY_DATA[initiative.priorityId] || PRIORITY_DATA['no-priority'];
    const projectIds = [
      ...new Set(
        projects
          .filter(
            (project) =>
              project.initiativeId === initiative.id ||
              initiative.projectIds.includes(project.id),
          )
          .map((project) => project.id),
      ),
    ];
    const progress = deriveInitiativeProgress(
      initiative.id,
      projects,
      initiative.projectIds,
    );
    const rollupProgress = deriveInitiativeProgress(
      initiative.id,
      allProjects,
      hierarchy.rollupProjectIds,
    );

    return {
      id: initiative.id,
      workspaceId: initiative.workspaceId,
      name: initiative.name,
      description: initiative.description,
      icon: initiative.icon,
      status: initiative.status,
      priority,
      owner,
      target: initiative.target,
      health,
      projectIds,
      parentInitiativeIds: hierarchy.parentInitiativeIds,
      childInitiativeIds: hierarchy.childInitiativeIds,
      descendantInitiativeIds: hierarchy.descendantInitiativeIds,
      rollupProjectIds: hierarchy.rollupProjectIds,
      projectCount: progress.projectCount,
      completedProjectCount: progress.completedProjectCount,
      progressPercent: progress.progressPercent,
      rollupProjectCount: rollupProgress.projectCount,
      rollupCompletedProjectCount: rollupProgress.completedProjectCount,
      rollupProgressPercent: rollupProgress.progressPercent,
      labels: labels.filter((label) => initiative.labelIds.includes(label.id)),
      resources: initiative.resources,
      activity: activities.map((activity) => ({
        id: activity.id,
        event: activity.event,
        actor: membersMap.get(activity.actorId),
        metadata: activity.metadata,
        createdAt: activity.createdAt,
      })),
      updates: updates.map((update) => ({
        id: update.id,
        authorId: update.authorId,
        author: membersMap.get(update.authorId) ?? null,
        health: update.health,
        blocks: update.blocks,
        reactions: Array.isArray(update.reactions) ? update.reactions : [],
        createdAt: update.createdAt,
      })),
      createdAt: initiative.createdAt
        ? initiative.createdAt.toISOString().split('T')[0]
        : undefined,
    };
  }

  private async assertWorkspaceAccess(memberId: string, initiative: Initiative) {
    const workspaceIds = await this.workspacesService.getAccessibleWorkspaceIds(memberId);
    if (!workspaceIds.includes(initiative.workspaceId)) {
      throw new NotFoundException(`Initiative ${initiative.id} not found`);
    }
  }

  private async isWorkspaceAdmin(memberId: string, workspaceId: string) {
    const [workspace, membership] = await Promise.all([
      this.em.findOne(Workspace, { id: workspaceId }),
      this.em.findOne(WorkspaceMember, { workspaceId, memberId }),
    ]);
    return workspace?.ownerId === memberId || canManageWorkspaceRole(membership?.role);
  }

  private async resolveWorkspaceId(memberId: string, requestedWorkspaceId?: string) {
    const workspaceIds = await this.workspacesService.getAccessibleWorkspaceIds(memberId);
    if (requestedWorkspaceId) {
      if (workspaceIds.includes(requestedWorkspaceId)) return requestedWorkspaceId;
      const workspace = await this.em.findOne(Workspace, {
        $or: [{ id: requestedWorkspaceId }, { slug: requestedWorkspaceId }],
      });
      if (!workspace || !workspaceIds.includes(workspace.id)) {
        throw new NotFoundException(`Workspace ${requestedWorkspaceId} not found`);
      }
      return workspace.id;
    }
    return requireWorkspaceSelection(workspaceIds);
  }

  private async validateProjectIds(
    memberId: string,
    workspaceId: string,
    projectIds: string[],
  ) {
    const uniqueProjectIds = [...new Set(projectIds)];
    if (uniqueProjectIds.length === 0) return [];

    const accessibleTeamIds = await this.workspacesService.getAccessibleTeamIds(memberId);
    const projects = await this.em.find(Project, { id: { $in: uniqueProjectIds } });
    const projectTeamLinks = await this.em.find(ProjectTeam, {
      projectId: { $in: uniqueProjectIds },
    });
    const teamIdsByProject = new Map<string, string[]>();
    for (const project of projects) {
      teamIdsByProject.set(project.id, [project.teamId]);
    }
    for (const link of projectTeamLinks) {
      const ids = teamIdsByProject.get(link.projectId) ?? [];
      if (!ids.includes(link.teamId)) ids.push(link.teamId);
      teamIdsByProject.set(link.projectId, ids);
    }
    const teams = await this.em.find(Team, {
      id: {
        $in: [...new Set([...teamIdsByProject.values()].flat())],
      },
    });
    const workspaceByTeamId = new Map(teams.map((team) => [team.id, team.workspaceId]));
    const foundIds = new Set(projects.map((project) => project.id));
    const invalid = uniqueProjectIds.filter((projectId) => {
      const project = projects.find((candidate) => candidate.id === projectId);
      const projectTeamIds = teamIdsByProject.get(projectId) ?? [];
      return (
        !project ||
        !accessibleTeamIds.includes(project.teamId) ||
        !areProjectTeamsInInitiativeWorkspace(
          projectTeamIds,
          workspaceByTeamId,
          workspaceId,
        )
      );
    });
    // Keep this explicit so an empty result can never be mistaken for valid input.
    for (const projectId of uniqueProjectIds) {
      if (!foundIds.has(projectId) && !invalid.includes(projectId))
        invalid.push(projectId);
    }
    if (invalid.length > 0) {
      throw new BadRequestException(
        `Project(s) are missing or outside the initiative workspace: ${[...new Set(invalid)].join(', ')}`,
      );
    }
    return uniqueProjectIds;
  }

  private async validateOwnerId(ownerId: string | null | undefined, workspaceId: string) {
    if (!ownerId) return;
    const membership = await this.em.findOne(WorkspaceMember, {
      workspaceId,
      memberId: ownerId,
    });
    if (!membership) {
      throw new BadRequestException(
        `Owner ${ownerId} is not a member of workspace ${workspaceId}`,
      );
    }
  }

  private async validateLabelIds(labelIds: string[], workspaceId: string) {
    const uniqueIds = [...new Set(labelIds)];
    if (uniqueIds.length === 0) return [];
    const labels = await this.em.find(Label, {
      id: { $in: uniqueIds },
      workspaceId,
      scope: { $in: ['project', 'both'] },
      archivedAt: null,
    });
    const found = new Set(labels.map((label) => label.id));
    const missing = uniqueIds.filter((id) => !found.has(id));
    if (missing.length > 0) {
      throw new BadRequestException(`Unknown initiative label(s): ${missing.join(', ')}`);
    }
    const groupIds = [...new Set(labels.map((label) => label.groupId).filter(Boolean))];
    const groups = await this.em.find(LabelGroup, {
      id: { $in: groupIds },
      workspaceId,
    });
    assertMutuallyExclusiveLabelSelection(labels, groups);
    return uniqueIds;
  }

  private async loadProjects(initiatives: Initiative[]) {
    const storedIds = [
      ...new Set(initiatives.flatMap((initiative) => initiative.projectIds)),
    ];
    const storedProjects =
      storedIds.length > 0 ? await this.em.find(Project, { id: { $in: storedIds } }) : [];
    const linkedProjects =
      initiatives.length > 0
        ? await this.em.find(Project, {
            initiativeId: { $in: initiatives.map((initiative) => initiative.id) },
          })
        : [];
    const projects = [
      ...new Map([...storedProjects, ...linkedProjects].map((p) => [p.id, p])).values(),
    ];
    const projectTeamLinks =
      projects.length > 0
        ? await this.em.find(ProjectTeam, {
            projectId: { $in: projects.map((project) => project.id) },
          })
        : [];
    const teams = await this.em.find(Team, {
      id: {
        $in: [
          ...new Set([
            ...projects.map((project) => project.teamId),
            ...projectTeamLinks.map((link) => link.teamId),
          ]),
        ],
      },
    });
    const workspaceByTeamId = new Map(teams.map((team) => [team.id, team.workspaceId]));
    return initiatives.map((initiative) =>
      projects.filter(
        (project) =>
          isProjectInInitiativeWorkspace(
            workspaceByTeamId.get(project.teamId),
            initiative.workspaceId,
          ) &&
          areProjectTeamsInInitiativeWorkspace(
            [
              project.teamId,
              ...projectTeamLinks
                .filter((link) => link.projectId === project.id)
                .map((link) => link.teamId),
            ],
            workspaceByTeamId,
            initiative.workspaceId,
          ) &&
          (project.initiativeId === initiative.id ||
            initiative.projectIds.includes(project.id)),
      ),
    );
  }

  private async loadHierarchySummaries(
    initiatives: Initiative[],
    projectsByInitiative: Project[][],
  ) {
    if (initiatives.length === 0) return new Map<string, InitiativeHierarchySummary>();
    const initiativeIds = initiatives.map((initiative) => initiative.id);
    const edges = await this.em.find(InitiativeHierarchy, {
      parentInitiativeId: { $in: initiativeIds },
    });
    const directProjects = new Map(
      initiatives.map((initiative, index) => [
        initiative.id,
        projectsByInitiative[index].map((project) => project.id),
      ]),
    );
    return buildInitiativeHierarchySummaries(initiativeIds, edges, directProjects);
  }

  private async loadActivities(initiatives: Initiative[]) {
    if (initiatives.length === 0) return [] as InitiativeActivity[][];
    const activities = await this.em.find(
      InitiativeActivity,
      { initiativeId: { $in: initiatives.map((initiative) => initiative.id) } },
      { orderBy: { createdAt: 'DESC' } },
    );
    return initiatives.map((initiative) =>
      activities.filter((activity) => activity.initiativeId === initiative.id),
    );
  }

  private async loadUpdates(initiatives: Initiative[]) {
    if (initiatives.length === 0) return [] as InitiativeUpdate[][];
    const updates = await this.em.find(
      InitiativeUpdate,
      { initiativeId: { $in: initiatives.map((initiative) => initiative.id) } },
      { orderBy: { createdAt: 'DESC' } },
    );
    return initiatives.map((initiative) =>
      updates.filter((update) => update.initiativeId === initiative.id),
    );
  }

  async findAll(memberId: string, requestedWorkspaceId?: string) {
    const workspaceIds = requestedWorkspaceId
      ? [await this.resolveWorkspaceId(memberId, requestedWorkspaceId)]
      : await this.workspacesService.getAccessibleWorkspaceIds(memberId);
    if (workspaceIds.length === 0) return [];
    const initiatives = await this.em.find(Initiative, {
      workspaceId: { $in: workspaceIds },
    });
    const membersMap = await this.getWorkspaceMembers(workspaceIds);
    const projectsByInitiative = await this.loadProjects(initiatives);
    const allProjects = [
      ...new Map(
        projectsByInitiative.flat().map((project) => [project.id, project]),
      ).values(),
    ];
    const hierarchyByInitiative = await this.loadHierarchySummaries(
      initiatives,
      projectsByInitiative,
    );
    const activitiesByInitiative = await this.loadActivities(initiatives);
    const updatesByInitiative = await this.loadUpdates(initiatives);
    const labels = await this.em.find(Label, {
      workspaceId: { $in: workspaceIds },
      scope: { $in: ['project', 'both'] },
    });

    return initiatives.map((ini, index) =>
      this.transformInitiative(
        ini,
        membersMap,
        projectsByInitiative[index],
        allProjects,
        hierarchyByInitiative.get(ini.id)!,
        activitiesByInitiative[index],
        labels,
        updatesByInitiative[index],
      ),
    );
  }

  async findOne(id: string, memberId: string) {
    const initiative = await this.em.findOne(Initiative, { id });
    if (!initiative) throw new NotFoundException(`Initiative ${id} not found`);
    await this.assertWorkspaceAccess(memberId, initiative);

    const membersMap = await this.getWorkspaceMembers([initiative.workspaceId]);
    const workspaceInitiatives = await this.em.find(Initiative, {
      workspaceId: initiative.workspaceId,
    });
    const projectsByInitiative = await this.loadProjects(workspaceInitiatives);
    const initiativeIndex = workspaceInitiatives.findIndex(
      (entry) => entry.id === initiative.id,
    );
    const allProjects = [
      ...new Map(
        projectsByInitiative.flat().map((project) => [project.id, project]),
      ).values(),
    ];
    const hierarchyByInitiative = await this.loadHierarchySummaries(
      workspaceInitiatives,
      projectsByInitiative,
    );
    const activitiesByInitiative = await this.loadActivities([initiative]);
    const updatesByInitiative = await this.loadUpdates([initiative]);
    const labels = await this.em.find(Label, {
      workspaceId: initiative.workspaceId,
      scope: { $in: ['project', 'both'] },
    });

    return this.transformInitiative(
      initiative,
      membersMap,
      projectsByInitiative[initiativeIndex],
      allProjects,
      hierarchyByInitiative.get(initiative.id)!,
      activitiesByInitiative[0],
      labels,
      updatesByInitiative[0],
    );
  }

  async create(dto: CreateInitiativeDto, memberId: string) {
    if (!dto.workspaceId) {
      throw new BadRequestException(
        'workspaceId is required when creating an initiative',
      );
    }
    const workspaceId = await this.resolveWorkspaceId(memberId, dto.workspaceId);
    const projectIds = await this.validateProjectIds(
      memberId,
      workspaceId,
      dto.projectIds || [],
    );
    const labelIds = await this.validateLabelIds(dto.labelIds || [], workspaceId);
    await this.validateOwnerId(dto.ownerId, workspaceId);
    if (dto.priorityId && !PRIORITY_DATA[dto.priorityId]) {
      throw new BadRequestException(`Unknown initiative priority ${dto.priorityId}`);
    }
    if (dto.healthId && !HEALTH_DATA[dto.healthId]) {
      throw new BadRequestException(`Unknown initiative health ${dto.healthId}`);
    }
    let id = dto.id?.trim() || v7();
    const existing = await this.em.findOne(Initiative, { id });
    if (existing) {
      id = `${id}-${v7()}`;
    }
    const initiative = new Initiative({
      id,
      workspaceId,
      name: dto.name,
      description: dto.description,
      icon: dto.icon || '🎯',
      status: dto.status || 'active',
      priorityId: dto.priorityId || 'no-priority',
      ownerId: dto.ownerId,
      target: dto.target,
      healthId: dto.healthId || 'on-track',
      projectIds,
      labelIds,
      resources: dto.resources || [],
    });
    const parentIds = [...new Set(dto.parentInitiativeIds ?? [])];

    await this.em.transactional(async (tx) => {
      if (parentIds.length > 0) {
        const workspace = await tx.findOne(
          Workspace,
          { id: workspaceId },
          { lockMode: LockMode.PESSIMISTIC_WRITE },
        );
        if (!workspace) throw new NotFoundException(`Workspace ${workspaceId} not found`);

        const workspaceInitiatives = await tx.find(Initiative, { workspaceId });
        const initiativeIds = [...workspaceInitiatives.map((entry) => entry.id), id];
        const availableIds = new Set(initiativeIds);
        if (parentIds.some((parentId) => !availableIds.has(parentId))) {
          throw new BadRequestException(
            'One or more parent initiatives are missing or outside the initiative workspace',
          );
        }
        const storedEdges = await tx.find(InitiativeHierarchy, {
          parentInitiativeId: {
            $in: initiativeIds.filter((initiativeId) => initiativeId !== id),
          },
        });
        const proposedEdges = [
          ...storedEdges,
          ...parentIds.map((parentInitiativeId) => ({
            parentInitiativeId,
            childInitiativeId: id,
          })),
        ];
        const violation = findInitiativeHierarchyViolation(initiativeIds, proposedEdges);
        if (violation?.type === 'max-depth') {
          throw new BadRequestException(
            `Initiative hierarchy cannot exceed ${violation.maxDepth} levels`,
          );
        }
        if (violation) {
          throw new BadRequestException(
            'Initiative hierarchy contains an invalid relationship',
          );
        }
      }

      tx.persist(initiative);
      tx.persist(
        new InitiativeActivity({
          initiativeId: id,
          actorId: memberId,
          event: 'created',
          metadata: { name: dto.name },
        }),
      );
      const projects =
        projectIds.length > 0 ? await tx.find(Project, { id: { $in: projectIds } }) : [];
      for (const project of projects) project.initiativeId = id;
      for (const parentInitiativeId of parentIds) {
        tx.persist(
          new InitiativeHierarchy({
            parentInitiativeId,
            childInitiativeId: id,
          }),
        );
      }
      await tx.flush();
    });
    return this.findOne(id, memberId);
  }

  async update(id: string, dto: UpdateInitiativeDto, memberId: string) {
    const initiative = await this.em.findOne(Initiative, { id });
    if (!initiative) throw new NotFoundException(`Initiative ${id} not found`);
    await this.assertWorkspaceAccess(memberId, initiative);

    if (dto.name !== undefined) initiative.name = dto.name;
    if (dto.description !== undefined)
      initiative.description = dto.description ?? undefined;
    if (dto.icon !== undefined) initiative.icon = dto.icon ?? '🎯';
    if (dto.status !== undefined) initiative.status = dto.status;
    if (dto.priorityId !== undefined) initiative.priorityId = dto.priorityId;
    if (dto.ownerId !== undefined) {
      await this.validateOwnerId(dto.ownerId, initiative.workspaceId);
      initiative.ownerId = dto.ownerId ?? undefined;
    }
    if (dto.target !== undefined) initiative.target = dto.target ?? undefined;
    if (dto.resources !== undefined) initiative.resources = dto.resources;
    if (dto.labelIds !== undefined) {
      initiative.labelIds = await this.validateLabelIds(
        dto.labelIds,
        initiative.workspaceId,
      );
    }
    if (dto.healthId !== undefined) {
      if (!HEALTH_DATA[dto.healthId]) {
        throw new BadRequestException(`Unknown initiative health ${dto.healthId}`);
      }
      initiative.healthId = dto.healthId;
    }
    if (dto.priorityId !== undefined && !PRIORITY_DATA[dto.priorityId]) {
      throw new BadRequestException(`Unknown initiative priority ${dto.priorityId}`);
    }
    if (dto.projectIds !== undefined) {
      const projectIds = await this.validateProjectIds(
        memberId,
        initiative.workspaceId,
        dto.projectIds,
      );
      const nextIds = new Set(projectIds);
      const previousIds = new Set(initiative.projectIds);
      const projectsToUnlink = await this.em.find(Project, {
        id: { $in: [...previousIds].filter((projectId) => !nextIds.has(projectId)) },
        initiativeId: initiative.id,
      });
      for (const project of projectsToUnlink) project.initiativeId = undefined;
      const projectsToLink = await this.em.find(Project, { id: { $in: projectIds } });
      for (const project of projectsToLink) project.initiativeId = initiative.id;
      initiative.projectIds = projectIds;
    }

    const changedFields = Object.keys(dto);
    if (changedFields.length > 0) {
      this.em.persist(
        new InitiativeActivity({
          initiativeId: id,
          actorId: memberId,
          event: 'updated',
          metadata: { fields: changedFields },
        }),
      );
    }

    await this.em.flush();
    return this.findOne(id, memberId);
  }

  async replaceParents(id: string, parentInitiativeIds: string[], memberId: string) {
    const nextParentIds = [...new Set(parentInitiativeIds)];
    await this.em.transactional(async (tx) => {
      const initiative = await tx.findOne(Initiative, { id });
      if (!initiative) throw new NotFoundException(`Initiative ${id} not found`);
      await this.assertWorkspaceAccess(memberId, initiative);

      const workspace = await tx.findOne(
        Workspace,
        { id: initiative.workspaceId },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!workspace)
        throw new NotFoundException(`Workspace ${initiative.workspaceId} not found`);
      const workspaceInitiatives = await tx.find(Initiative, {
        workspaceId: initiative.workspaceId,
      });
      const initiativeIds = workspaceInitiatives.map((entry) => entry.id);
      const availableIds = new Set(initiativeIds);
      const invalidParents = nextParentIds.filter(
        (parentId) => !availableIds.has(parentId),
      );
      if (invalidParents.length > 0) {
        throw new BadRequestException(
          'One or more parent initiatives are missing or outside the initiative workspace',
        );
      }

      const storedEdges = await tx.find(InitiativeHierarchy, {
        parentInitiativeId: { $in: initiativeIds },
      });
      const proposedEdges = [
        ...storedEdges.filter((edge) => edge.childInitiativeId !== initiative.id),
        ...nextParentIds.map((parentInitiativeId) => ({
          parentInitiativeId,
          childInitiativeId: initiative.id,
        })),
      ];
      const violation = findInitiativeHierarchyViolation(initiativeIds, proposedEdges);
      if (violation?.type === 'cycle') {
        throw new BadRequestException('Initiative hierarchy cannot contain a cycle');
      }
      if (violation?.type === 'max-depth') {
        throw new BadRequestException(
          `Initiative hierarchy cannot exceed ${violation.maxDepth} levels`,
        );
      }
      if (violation) {
        throw new BadRequestException(
          'Initiative hierarchy contains an invalid relationship',
        );
      }

      const previousEdges = await tx.find(InitiativeHierarchy, {
        childInitiativeId: initiative.id,
      });
      const previousParentIds = previousEdges
        .map((edge) => edge.parentInitiativeId)
        .sort();
      if (
        JSON.stringify(previousParentIds) !== JSON.stringify([...nextParentIds].sort())
      ) {
        tx.remove(previousEdges);
        for (const parentInitiativeId of nextParentIds) {
          tx.persist(
            new InitiativeHierarchy({
              parentInitiativeId,
              childInitiativeId: initiative.id,
            }),
          );
        }
        tx.persist(
          new InitiativeActivity({
            initiativeId: initiative.id,
            actorId: memberId,
            event: 'updated hierarchy',
            metadata: { parentInitiativeIds: nextParentIds },
          }),
        );
        await tx.flush();
      }
    });
    return this.findOne(id, memberId);
  }

  async delete(id: string, memberId: string) {
    return this.em.transactional(async (tx) => {
      const initiative = await tx.findOne(Initiative, { id });
      if (!initiative) return { success: true };
      await this.assertWorkspaceAccess(memberId, initiative);
      const workspace = await tx.findOne(
        Workspace,
        { id: initiative.workspaceId },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!workspace)
        throw new NotFoundException(`Workspace ${initiative.workspaceId} not found`);

      const projects = await tx.find(Project, { initiativeId: id });
      for (const project of projects) project.initiativeId = undefined;
      const hierarchyEdges = await tx.find(InitiativeHierarchy, {
        $or: [{ parentInitiativeId: id }, { childInitiativeId: id }],
      });
      tx.remove(hierarchyEdges);
      tx.persist(
        new InitiativeActivity({
          initiativeId: id,
          actorId: memberId,
          event: 'deleted',
        }),
      );
      initiative.deletedAt = new Date();
      await tx.flush();
      return { success: true };
    });
  }

  async addUpdate(id: string, dto: CreateInitiativeUpdateDto, memberId: string) {
    const initiative = await this.em.findOne(Initiative, { id });
    if (!initiative) throw new NotFoundException(`Initiative ${id} not found`);
    await this.assertWorkspaceAccess(memberId, initiative);
    initiative.healthId = dto.health;
    this.em.persist(
      new InitiativeUpdate({
        initiativeId: id,
        authorId: memberId,
        health: dto.health,
        blocks: dto.blocks ?? [],
      }),
    );
    this.em.persist(
      new InitiativeActivity({
        initiativeId: id,
        actorId: memberId,
        event: 'posted an update',
        metadata: { health: dto.health },
      }),
    );
    await this.em.flush();
    return this.findOne(id, memberId);
  }

  private async assertCanChangeUpdate(
    initiativeId: string,
    updateId: string,
    memberId: string,
  ) {
    const { initiative, update } = await this.assertUpdateAccess(
      initiativeId,
      updateId,
      memberId,
    );
    if (
      update.authorId !== memberId &&
      !(await this.isWorkspaceAdmin(memberId, initiative.workspaceId))
    ) {
      throw new ForbiddenException(
        'Only the author and workspace admins can change this initiative update',
      );
    }
    return { initiative, update };
  }

  private async assertUpdateAccess(
    initiativeId: string,
    updateId: string,
    memberId: string,
  ) {
    const initiative = await this.em.findOne(Initiative, { id: initiativeId });
    if (!initiative) throw new NotFoundException(`Initiative ${initiativeId} not found`);
    await this.assertWorkspaceAccess(memberId, initiative);

    const update = await this.em.findOne(InitiativeUpdate, {
      id: updateId,
      initiativeId,
    });
    if (!update) throw new NotFoundException(`Initiative update ${updateId} not found`);
    return { initiative, update };
  }

  private async syncHealthFromLatestUpdate(
    initiative: Initiative,
    excludedUpdateId?: string,
  ) {
    const [latest] = await this.em.find(
      InitiativeUpdate,
      {
        initiativeId: initiative.id,
        ...(excludedUpdateId ? { id: { $ne: excludedUpdateId } } : {}),
      },
      { orderBy: { createdAt: 'DESC' }, limit: 1 },
    );
    initiative.healthId = latest?.health ?? 'no-update';
  }

  async updateUpdate(
    initiativeId: string,
    updateId: string,
    dto: UpdateInitiativeUpdateDto,
    memberId: string,
  ) {
    const { initiative, update } = await this.assertCanChangeUpdate(
      initiativeId,
      updateId,
      memberId,
    );
    if (dto.health !== undefined) update.health = dto.health;
    if (dto.blocks !== undefined) update.blocks = dto.blocks;

    const latest = await this.em.findOne(
      InitiativeUpdate,
      { initiativeId: initiative.id },
      { orderBy: { createdAt: 'DESC' } },
    );
    if (latest?.id === update.id) initiative.healthId = update.health;
    this.em.persist(
      new InitiativeActivity({
        initiativeId,
        actorId: memberId,
        event: 'updated initiative update',
        metadata: { updateId, fields: Object.keys(dto) },
      }),
    );
    await this.em.flush();
    return this.findOne(initiativeId, memberId);
  }

  async deleteUpdate(initiativeId: string, updateId: string, memberId: string) {
    const { initiative, update } = await this.assertCanChangeUpdate(
      initiativeId,
      updateId,
      memberId,
    );
    this.em.remove(update);
    await this.syncHealthFromLatestUpdate(initiative, update.id);
    this.em.persist(
      new InitiativeActivity({
        initiativeId,
        actorId: memberId,
        event: 'deleted initiative update',
        metadata: { updateId },
      }),
    );
    await this.em.flush();
    return this.findOne(initiativeId, memberId);
  }

  async addUpdateReaction(
    initiativeId: string,
    updateId: string,
    emoji: string,
    memberId: string,
  ) {
    const { update } = await this.assertUpdateAccess(initiativeId, updateId, memberId);
    const reactions = Array.isArray(update.reactions) ? [...update.reactions] : [];
    const found = reactions.find((reaction: any) => reaction.emoji === emoji);
    if (found) {
      const userIds = Array.isArray(found.userIds) ? found.userIds : [];
      if (!userIds.includes(memberId)) {
        found.userIds = [...userIds, memberId];
        found.count = found.userIds.length;
      }
    } else {
      reactions.push({ emoji, count: 1, userIds: [memberId] });
    }
    update.reactions = reactions;
    this.em.persist(
      new InitiativeActivity({
        initiativeId,
        actorId: memberId,
        event: 'reacted to initiative update',
        metadata: { updateId, emoji },
      }),
    );
    await this.em.flush();
    return this.findOne(initiativeId, memberId);
  }

  async removeUpdateReaction(
    initiativeId: string,
    updateId: string,
    emoji: string,
    memberId: string,
  ) {
    const { update } = await this.assertUpdateAccess(initiativeId, updateId, memberId);
    const reactions = Array.isArray(update.reactions) ? update.reactions : [];
    const found = reactions.find((reaction: any) => reaction.emoji === emoji);
    if (!found || !Array.isArray(found.userIds)) {
      return this.findOne(initiativeId, memberId);
    }
    const userIds = found.userIds.filter((userId: string) => userId !== memberId);
    update.reactions = reactions
      .map((reaction: any) =>
        reaction.emoji === emoji
          ? { ...reaction, userIds, count: userIds.length }
          : reaction,
      )
      .filter((reaction: any) => reaction.emoji !== emoji || reaction.count > 0);
    this.em.persist(
      new InitiativeActivity({
        initiativeId,
        actorId: memberId,
        event: 'removed reaction from initiative update',
        metadata: { updateId, emoji },
      }),
    );
    await this.em.flush();
    return this.findOne(initiativeId, memberId);
  }
}
