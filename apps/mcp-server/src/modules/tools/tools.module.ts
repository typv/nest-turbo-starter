import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerCostTools } from './cost.tools';
import { registerCycleTools } from './cycle.tools';
import { registerDocumentTools } from './document.tools';
import { registerInitiativeTools } from './initiative.tools';
import { registerIssueTools } from './issue.tools';
import { registerLabelTools } from './label.tools';
import { registerMemberTools } from './member.tools';
import { registerProjectTools } from './project.tools';
import { registerRecurringTaskTools } from './recurring-task.tools';
import { registerTargetTools } from './target.tools';
import { registerTeamTools } from './team.tools';
import { ToolContext } from './tool-registration.util';
import { registerUptimeTools } from './uptime.tools';
import { registerViewTools } from './view.tools';
import { registerWorkspaceTools } from './workspace.tools';

export function registerAllTools(server: McpServer, ctx: ToolContext): void {
  registerWorkspaceTools(server, ctx);
  registerTeamTools(server, ctx);
  registerIssueTools(server, ctx);
  registerProjectTools(server, ctx);
  registerCycleTools(server, ctx);
  registerLabelTools(server, ctx);
  registerMemberTools(server, ctx);
  registerInitiativeTools(server, ctx);
  registerViewTools(server, ctx);
  registerCostTools(server, ctx);
  registerTargetTools(server, ctx);
  registerRecurringTaskTools(server, ctx);
  registerDocumentTools(server, ctx);
  registerUptimeTools(server, ctx);
}
