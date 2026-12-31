import type { IntegrationScopeType } from '../../data-access';

/** A monitored server of the project stopped answering, or answers again. */
export const SERVER_EVENT_TYPES = [
  'project.server_down',
  'project.server_recovered',
] as const;

export type ServerEventType = (typeof SERVER_EVENT_TYPES)[number];

/**
 * Event types that integrations (Telegram today) can subscribe to. Subscriptions store a
 * subset of these as their filter; anything not listed here is never published.
 */
// No `project.created`: a project has no linked groups at the moment it is created.
export const INTEGRATION_EVENT_TYPES = [
  'project.updated',
  'project.health_update',
  'project.milestone_added',
  'project.milestone_updated',
  'project.milestone_deleted',
  'project.milestone_toggled',
  'project.deleted',
  ...SERVER_EVENT_TYPES,
  'issue.created',
  'issue.status_changed',
  'issue.assigned',
  'issue.priority_changed',
  'issue.title_changed',
  'issue.description_changed',
  'issue.estimate_changed',
  'issue.commented',
] as const;

export type IntegrationEventType = (typeof INTEGRATION_EVENT_TYPES)[number];

/** Filter applied to newly linked destinations; admins can change it per subscription. */
export const DEFAULT_INTEGRATION_EVENT_FILTER: readonly IntegrationEventType[] = [
  'project.health_update',
  'project.milestone_added',
  'project.milestone_toggled',
  'project.deleted',
  ...SERVER_EVENT_TYPES,
  'issue.created',
  'issue.status_changed',
  'issue.assigned',
  'issue.commented',
];

/**
 * Events of workspace-level subscriptions. Kept apart from INTEGRATION_EVENT_TYPES, which
 * lists what a project's groups can choose from.
 */
export const TARGET_EVENT_TYPES = [
  'target.progress',
  'target.reached',
  'target.reminder',
] as const;

export type TargetEventType = (typeof TARGET_EVENT_TYPES)[number];

/**
 * Not in any event filter: every recurring task names the groups it reminds, so groups that
 * were linked before this event existed receive it as well.
 */
export const RECURRING_REMINDER_EVENT_TYPE = 'recurring.reminder';

/** Event filter of a destination when it is linked. */
export const DEFAULT_EVENT_FILTERS: Readonly<
  Record<IntegrationScopeType, readonly string[]>
> = {
  project: DEFAULT_INTEGRATION_EVENT_FILTER,
  workspace: TARGET_EVENT_TYPES,
};

const PROJECT_ACTIVITY_EVENT_TYPES: Readonly<Record<string, IntegrationEventType>> = {
  updated: 'project.updated',
  health_update: 'project.health_update',
  milestone_added: 'project.milestone_added',
  milestone_updated: 'project.milestone_updated',
  milestone_deleted: 'project.milestone_deleted',
  milestone_toggled: 'project.milestone_toggled',
  deleted: 'project.deleted',
};

const ISSUE_ACTIVITY_EVENT_TYPES: Readonly<Record<string, IntegrationEventType>> = {
  created: 'issue.created',
  status: 'issue.status_changed',
  assignment: 'issue.assigned',
  priority: 'issue.priority_changed',
  title: 'issue.title_changed',
  description: 'issue.description_changed',
  estimate: 'issue.estimate_changed',
};

/** Maps a `ProjectActivity.event` to an integration event type, or null when not published. */
export function projectActivityEventType(event: string): IntegrationEventType | null {
  return PROJECT_ACTIVITY_EVENT_TYPES[event] ?? null;
}

/** Maps an `IssueActivity.event` to an integration event type, or null when not published. */
export function issueActivityEventType(event: string): IntegrationEventType | null {
  return ISSUE_ACTIVITY_EVENT_TYPES[event] ?? null;
}

export function isIntegrationEventType(value: unknown): value is IntegrationEventType {
  return (
    typeof value === 'string' &&
    (INTEGRATION_EVENT_TYPES as readonly string[]).includes(value)
  );
}
