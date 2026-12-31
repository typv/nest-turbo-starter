import { RequestContext } from '@mikro-orm/core';
import { Team, Workspace, WorkspaceMember } from '../../data-access';

const READ_WRITE =
  /^\/circle\/api\/(issues|projects|cycles|teams|labels|initiatives|views)(\/|$)/;
/** mcp-server lists workspaces to check a token; the limit below leaves only one in it. */
const READ_ONLY =
  /^\/circle\/api\/(members(\/|$)|workspaces$|workspaces\/[^/]+\/project-statuses$)/;
/** Parts where only some routes have a tool: no files, trash, deleted documents or reminders. */
const SINGLE_ROUTES: readonly [methods: string[], path: RegExp][] = [
  [['GET', 'POST'], /^\/circle\/api\/costs\/bills$/],
  [['PUT', 'DELETE'], /^\/circle\/api\/costs\/(bills|rates)\/[^/]+$/],
  [['GET', 'POST'], /^\/circle\/api\/targets(\/[^/]+\/entries)?$/],
  [['PATCH'], /^\/circle\/api\/targets\/[^/]+$/],
  [['DELETE'], /^\/circle\/api\/targets\/[^/]+\/entries\/[^/]+$/],
  [['GET', 'POST'], /^\/circle\/api\/recurring-tasks$/],
  [['PATCH'], /^\/circle\/api\/recurring-tasks\/[^/]+$/],
  [['GET'], /^\/circle\/api\/recurring-tasks\/[^/]+\/history$/],
  [['PUT', 'DELETE'], /^\/circle\/api\/recurring-tasks\/[^/]+\/periods\/[^/]+$/],
  [['GET'], /^\/circle\/api\/documents\/(?!trash$)[^/]+$/i],
  [['POST'], /^\/circle\/api\/documents(\/folders)?$/],
  [['PATCH'], /^\/circle\/api\/documents\/(folders\/)?[^/]+$/],
  [['GET'], /^\/circle\/api\/monitors$/],
];

/** The routes behind the tools given to the agent; nothing about accounts, keys or invitations. */
export function isAgentRoute(method: string, path: string): boolean {
  return (
    READ_WRITE.test(path) ||
    (method === 'GET' && READ_ONLY.test(path)) ||
    SINGLE_ROUTES.some(
      ([methods, pattern]) => methods.includes(method) && pattern.test(path),
    )
  );
}

/**
 * Hides every other workspace from the current request. Access checks all start from these
 * three entities, so the rules themselves do not need to know about the agent.
 *
 * Raw SQL and query builders ignore filters: do not add such a route to the agent.
 */
export function limitRequestToWorkspace(workspaceId: string): void {
  const em = RequestContext.getEntityManager();
  // Without a request context this would filter every caller of the service.
  if (!em) throw new Error('Agent requests need a request-scoped EntityManager');
  em.addFilter({
    name: 'agentWorkspace',
    cond: { id: workspaceId },
    entity: Workspace,
  });
  em.addFilter({
    name: 'agentWorkspaceRows',
    cond: { workspaceId },
    entity: [WorkspaceMember, Team],
  });
}
