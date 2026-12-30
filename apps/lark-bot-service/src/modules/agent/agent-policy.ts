import {
  chosenAccess,
  LarkAgentConfig,
  missingFields,
  restrictAccess,
} from '@app/common/lark-agent/agent-config';
import { findToolEntry, ToolAccess } from '@app/common/lark-agent/agent-tool-catalog';

export const MAX_UNCONFIRMED_WRITES = 5;

export interface AgentCall {
  tool: string;
  /** Without `confirm`: only {@link toToolArguments} adds it. */
  args: Record<string, unknown>;
  /** From the MCP annotations of the tool. */
  destructive: boolean;
}

/** The bot counts and shortens lists itself: a page the model chose would look like all. */
const MAX_LISTED_ISSUES = 1_000;

/** Parameters that code fills in, by {@link toToolArguments}. */
export const HIDDEN_PARAMETERS = new Set(['confirm', 'limit', 'offset']);

const REMOVING_ACTIONS = new Set<unknown>(['delete', 'remove']);
const CONFIRM_WORDS = new Set(['đồng ý', 'dong y', 'ok']);
// "huỷ" and "hủy" are two spellings with the tone mark on a different vowel.
const CANCEL_WORDS = new Set(['huỷ', 'hủy', 'huy']);

/** Decides what a call may do on its own; the settings can only make that stricter. */
export function classifyCall(
  call: AgentCall,
  config: LarkAgentConfig,
): ToolAccess | 'deny' {
  return restrictAccess(
    defaultAccess(call),
    chosenAccess(config, call.tool, call.args.action),
  );
}

/** Why the workspace's settings do not let a call run at all, or undefined. */
export function findRefusal(
  call: AgentCall,
  config: LarkAgentConfig,
): { missing: string[] } | undefined {
  if (classifyCall(call, config) === 'deny') return { missing: [] };
  const missing = missingFields(config, call.tool, call.args);
  return missing.length > 0 ? { missing } : undefined;
}

/** Anything unknown waits for the sender. */
function defaultAccess({ tool, args, destructive }: AgentCall): ToolAccess {
  const access = findToolEntry(tool, args.action)?.access ?? 'confirm';
  if (destructive) return 'confirm';
  // Members can also be replaced through the plain create and update tools.
  return access === 'write' && args.memberIds !== undefined ? 'confirm' : access;
}

/** Arguments for running a call that the policy, or the sender, has already allowed. */
export function toToolArguments({ tool, args, destructive }: AgentCall) {
  if (tool === 'issue_list') return { ...args, limit: MAX_LISTED_ISSUES, offset: 0 };
  return destructive || REMOVING_ACTIONS.has(args.action)
    ? { ...args, confirm: true }
    : args;
}

/** Reads the sender's answer to a pending confirmation; only the bare word counts. */
export function readDecision(text: string): 'confirm' | 'cancel' | undefined {
  const words = text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s.!]+/g, ' ')
    .trim();
  if (CONFIRM_WORDS.has(words)) return 'confirm';
  return CANCEL_WORDS.has(words) ? 'cancel' : undefined;
}
