import { EntityManager } from '@mikro-orm/core';
import { reachesTarget } from './target-progress';
import { Member, type Target, type TargetEntry, type Workspace } from '../../data-access';
import { publishTargetEvent } from '../integrations/integration-event-publisher';

export function targetsPath(workspace: Workspace) {
  return `/${workspace.slug ?? workspace.id}/targets`;
}

/** Queues the message about a new entry; the caller's transaction commits both. */
export async function publishTargetEntry(
  em: EntityManager,
  input: {
    workspace: Workspace;
    target: Target;
    entry: TargetEntry;
    /** Total before this entry. */
    before: number;
  },
) {
  const { workspace, target, entry, before } = input;
  const actor = await em.findOne(Member, { id: entry.actorId });
  const amount = Number(entry.amount);
  const total = Number(target.targetValue);
  const achieved = before + amount;
  await publishTargetEvent(em, {
    workspaceId: workspace.id,
    eventType: reachesTarget(before, achieved, total)
      ? 'target.reached'
      : 'target.progress',
    actorId: entry.actorId,
    payload: {
      workspaceName: workspace.name,
      label: target.label,
      unit: target.unit,
      actorName: actor?.name || 'Ai đó',
      amount,
      reason: entry.reason,
      achieved,
      total,
      path: targetsPath(workspace),
    },
  });
}
