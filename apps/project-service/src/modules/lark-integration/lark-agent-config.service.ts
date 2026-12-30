import { agentBaseInstructions } from '@app/common/lark-agent/agent-base-instructions';
import {
  accessChoices,
  DEFAULT_AGENT_CONFIG,
  type LarkAgentConfig,
  REQUIRABLE_FIELDS,
} from '@app/common/lark-agent/agent-config';
import { TOOL_LISTINGS } from '@app/common/lark-agent/agent-tool-catalog';
import { EntityManager } from '@mikro-orm/core';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Workspace, WorkspaceLarkAgentConfig, WorkspaceMember } from '../../data-access';
import { canManageWorkspaceRole } from '../access-control';

const ACCESS_BY_KEY = new Map(TOOL_LISTINGS.map(({ key, access }) => [key, access]));

const TOOLS = TOOL_LISTINGS.map(({ key, access }) => ({
  key,
  area: key.split('_')[0],
  access,
  choices: accessChoices(access),
  fields: Object.hasOwn(REQUIRABLE_FIELDS, key) ? REQUIRABLE_FIELDS[key] : [],
}));

/** Settings of the Lark agent, for the owner and admins of a workspace. */
@Injectable()
export class LarkAgentConfigService {
  constructor(private readonly em: EntityManager) {}

  async get(workspaceIdOrSlug: string, actorId: string) {
    const workspace = await this.findManagedWorkspace(workspaceIdOrSlug, actorId);
    return toResponse(await readAgentConfig(this.em, workspace.id));
  }

  async update(workspaceIdOrSlug: string, actorId: string, input: LarkAgentConfig) {
    const workspace = await this.findManagedWorkspace(workspaceIdOrSlug, actorId);
    const config = checkedConfig(input);
    await this.em.upsert(WorkspaceLarkAgentConfig, {
      workspaceId: workspace.id,
      config,
      updatedBy: actorId,
      updatedAt: new Date(),
    });
    return toResponse(config);
  }

  /** Others get the answer of a workspace that does not exist. */
  private async findManagedWorkspace(workspaceIdOrSlug: string, actorId: string) {
    const workspace = await this.em.findOne(Workspace, {
      $or: [{ id: workspaceIdOrSlug }, { slug: workspaceIdOrSlug }],
    });
    const membership = workspace
      ? await this.em.findOne(WorkspaceMember, {
          workspaceId: workspace.id,
          memberId: actorId,
        })
      : null;
    if (
      !workspace ||
      (workspace.ownerId !== actorId && !canManageWorkspaceRole(membership?.role))
    ) {
      throw new NotFoundException('Workspace not found');
    }
    return workspace;
  }
}

export async function readAgentConfig(
  em: EntityManager,
  workspaceId: string,
): Promise<LarkAgentConfig> {
  const row = await em.findOne(WorkspaceLarkAgentConfig, { workspaceId });
  return row?.config ?? DEFAULT_AGENT_CONFIG;
}

function toResponse(config: LarkAgentConfig) {
  return { config, tools: TOOLS, baseInstructions: agentBaseInstructions() };
}

/** Refuses what the catalog does not allow, and keeps only what differs from it. */
function checkedConfig(input: LarkAgentConfig): LarkAgentConfig {
  const { instructions, rules, topic, toolAccess, requiredFields, followUps } = input;
  for (const [key, chosen] of Object.entries(toolAccess)) {
    if (!accessChoices(accessOf(key)).includes(chosen)) {
      throw new BadRequestException(`"${key}" cannot be set to "${String(chosen)}"`);
    }
  }
  for (const [key, fields] of Object.entries(requiredFields)) {
    const known = Object.hasOwn(REQUIRABLE_FIELDS, key) ? REQUIRABLE_FIELDS[key] : [];
    if (!Array.isArray(fields) || !fields.every((field) => known.includes(field))) {
      throw new BadRequestException(`Those fields cannot be required for "${key}"`);
    }
  }
  for (const { tool } of followUps) {
    if (accessOf(tool) === 'read') {
      throw new BadRequestException(
        `"${tool}" changes nothing, so nothing can follow it`,
      );
    }
  }
  return {
    instructions: instructions.trim(),
    rules: rules.map(({ id, text, enabled }) => ({ id, text: text.trim(), enabled })),
    topic: {
      enabled: topic.enabled,
      scope: topic.scope.trim(),
      refusal: topic.refusal.trim(),
    },
    toolAccess: Object.fromEntries(
      Object.entries(toolAccess).filter(
        ([key, chosen]) => chosen !== accessChoices(accessOf(key))[0],
      ),
    ),
    requiredFields: Object.fromEntries(
      Object.entries(requiredFields)
        .filter(([, fields]) => fields.length > 0)
        .map(([key, fields]) => [key, [...new Set(fields)]]),
    ),
    followUps: followUps.map(({ id, tool, instruction, enabled }) => ({
      id,
      tool,
      instruction: instruction.trim(),
      enabled,
    })),
  };
}

function accessOf(key: string) {
  const access = ACCESS_BY_KEY.get(key);
  if (!access) throw new BadRequestException(`Unknown tool "${key}"`);
  return access;
}
