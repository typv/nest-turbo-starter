import { apiClient } from './api-client';

export type AgentAccess = 'allow' | 'confirm' | 'deny';

export interface AgentRule {
   id: string;
   text: string;
   enabled: boolean;
}

/** What the assistant does after a call of `tool` succeeded. */
export interface AgentFollowUp {
   id: string;
   tool: string;
   instruction: string;
   enabled: boolean;
}

export interface LarkAgentConfig {
   instructions: string;
   rules: AgentRule[];
   topic: { enabled: boolean; scope: string; refusal: string };
   /** By tool key; a tool that is not listed has the first of its choices. */
   toolAccess: Record<string, AgentAccess>;
   requiredFields: Record<string, string[]>;
   followUps: AgentFollowUp[];
}

export interface AgentTool {
   key: string;
   /** What the tool works on, e.g. "issue". */
   area: string;
   access: 'read' | 'write' | 'confirm';
   /** From the default to the strictest. */
   choices: AgentAccess[];
   /** Fields that can be required. */
   fields: string[];
}

export interface LarkAgentConfigResponse {
   config: LarkAgentConfig;
   tools: AgentTool[];
   /** The part of the prompt that cannot be changed. */
   baseInstructions: string;
}

/** The API refuses more than this. */
export const AGENT_CONFIG_LIMITS = {
   instructions: 4000,
   rules: 30,
   ruleText: 300,
   topicScope: 1000,
   topicRefusal: 300,
   followUps: 20,
   followUpInstruction: 500,
} as const;

const path = (workspaceId: string) => `/circle/api/workspaces/${workspaceId}/lark-agent-config`;

export const larkAgentConfigService = {
   get(workspaceId: string) {
      return apiClient<LarkAgentConfigResponse>(path(workspaceId));
   },

   update(workspaceId: string, config: LarkAgentConfig) {
      return apiClient<LarkAgentConfigResponse>(path(workspaceId), {
         method: 'PUT',
         body: JSON.stringify(config),
      });
   },
};
