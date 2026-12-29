import { Workspace } from '../../data-access';

/** Base URL of a workspace in the web app, without a trailing slash. */
export function workspaceWebUrl(workspace: Workspace): string {
  const frontendUrl = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '') ?? '';
  return `${frontendUrl}/${encodeURIComponent(workspace.slug)}`;
}
