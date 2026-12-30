import {
  findToolEntry,
  TOOL_LISTINGS,
  ToolAccess,
  ToolKey,
  toolKey,
} from './agent-tool-catalog';

/** What an administrator chose for a call. It can only add to the access in the catalog. */
export type ChosenAccess = 'allow' | 'confirm' | 'deny';

export interface AgentRule {
  id: string;
  text: string;
  enabled: boolean;
}

/** What the agent is told after a call of `tool` succeeded. */
export interface AgentFollowUp {
  id: string;
  tool: ToolKey;
  instruction: string;
  enabled: boolean;
}

/** Settings of the Lark agent of one workspace. */
export interface LarkAgentConfig {
  instructions: string;
  rules: AgentRule[];
  topic: { enabled: boolean; scope: string; refusal: string };
  toolAccess: Record<ToolKey, ChosenAccess>;
  requiredFields: Record<ToolKey, string[]>;
  followUps: AgentFollowUp[];
}

export const DEFAULT_AGENT_CONFIG: Readonly<LarkAgentConfig> = {
  instructions: '',
  rules: [],
  topic: { enabled: false, scope: '', refusal: '' },
  toolAccess: {},
  requiredFields: {},
  followUps: [],
};

export const AGENT_CONFIG_LIMITS = {
  instructions: 4_000,
  rules: 30,
  ruleText: 300,
  topicScope: 1_000,
  topicRefusal: 300,
  followUps: 20,
  followUpInstruction: 500,
} as const;

/**
 * Fields that can be required when something is created. Updates have none: there, a missing
 * field only means that it stays as it is.
 */
export const REQUIRABLE_FIELDS: Readonly<Record<ToolKey, readonly string[]>> = {
  issue_create: [
    'description',
    'assigneeId',
    'projectId',
    'dueDate',
    'priorityId',
    'estimate',
    'labelIds',
    'cycleId',
  ],
  project_create: ['leadId', 'startDate', 'targetDate', 'priorityId', 'summary'],
  initiative_create: ['ownerId', 'target', 'description'],
};

const CHOICES: Readonly<Record<ToolAccess, readonly ChosenAccess[]>> = {
  read: ['allow', 'deny'],
  write: ['allow', 'confirm', 'deny'],
  confirm: ['confirm', 'deny'],
};

/** The choices an administrator has for a call; none of them loosens the catalog. */
export function accessChoices(access: ToolAccess): readonly ChosenAccess[] {
  return CHOICES[access];
}

/** The stricter of what the code and the administrator decide for a call. */
export function restrictAccess(
  access: ToolAccess,
  chosen: ChosenAccess | undefined,
): ToolAccess | 'deny' {
  if (chosen === 'deny') return 'deny';
  return chosen === 'confirm' && access === 'write' ? 'confirm' : access;
}

export function chosenAccess(
  config: LarkAgentConfig,
  tool: string,
  action?: unknown,
): ChosenAccess | undefined {
  const key = toolKey(tool, action);
  return key === undefined ? undefined : own(config.toolAccess, key);
}

/** The required fields that a call leaves empty. */
export function missingFields(
  config: LarkAgentConfig,
  tool: string,
  args: Readonly<Record<string, unknown>>,
): string[] {
  return (own(config.requiredFields, tool) ?? []).filter((field) => isBlank(args[field]));
}

/** What the agent is told after this call, of the entries that are on. */
export function followUpsOf(
  config: LarkAgentConfig,
  tool: string,
  action?: unknown,
): AgentFollowUp[] {
  const key = toolKey(tool, action);
  return config.followUps.filter((entry) => entry.enabled && entry.tool === key);
}

/** Labels of the calls that are turned off, for the prompt. */
export function deniedLabels(config: LarkAgentConfig): string[] {
  return TOOL_LISTINGS.filter(({ key }) => own(config.toolAccess, key) === 'deny').map(
    ({ key }) => {
      const [tool, action] = key.split(':');
      return findToolEntry(tool, action)?.label || key;
    },
  );
}

/** Priorities always have an id, so "no priority" is an empty value too. */
function isBlank(value: unknown): boolean {
  if (value === undefined || value === null || value === 'no-priority') return true;
  if (typeof value === 'string') return value.trim() === '';
  return Array.isArray(value) && value.length === 0;
}

/** Keys come from the model or the database, so inherited ones must not count. */
function own<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}
