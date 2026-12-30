import type { AgentTool, LarkAgentConfig } from '@/services/lark-agent-config.service';

export interface SectionProps {
   config: LarkAgentConfig;
   onChange: (changes: Partial<LarkAgentConfig>) => void;
}

export interface ToolSectionProps extends SectionProps {
   tools: AgentTool[];
}
