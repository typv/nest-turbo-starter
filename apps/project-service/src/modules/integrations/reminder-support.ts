import { EntityManager } from '@mikro-orm/core';
import {
  IntegrationSubscription,
  Member,
  WorkspaceLarkMember,
  WorkspaceMember,
} from '../../data-access';

/** Whom a reminder reaches: linked groups, and members to tag in them. */
export interface ReminderAudience {
  groupIds: string[];
  mentionMemberIds: string[];
}

/** Which of the referenced groups and members the workspace has. */
export async function findReminderAudience(
  em: EntityManager,
  workspaceId: string,
  references: ReminderAudience[],
) {
  const all = (key: keyof ReminderAudience) => ({
    $in: [...new Set(references.flatMap((item) => item[key]))],
  });
  const groups = await em.find(IntegrationSubscription, {
    id: all('groupIds'),
    workspaceId,
    scopeType: 'workspace',
    scopeId: workspaceId,
  });
  const members = await em.find(WorkspaceMember, {
    memberId: all('mentionMemberIds'),
    workspaceId,
  });
  return {
    groups: new Set(groups.map((group) => group.id)),
    members: new Set(members.map((member) => member.memberId)),
  };
}

/** The chosen people who are still in the workspace and have a Lark account set. */
export async function loadLarkMentions(
  em: EntityManager,
  workspaceId: string,
  memberIds: string[],
): Promise<{ name: string; openId: string }[]> {
  if (memberIds.length === 0) return [];
  const chosen = { workspaceId, memberId: { $in: memberIds } };
  // Account ids are typed in by hand, and Lark reads "all" as everyone in the group.
  const accounts = await em.find(WorkspaceLarkMember, {
    ...chosen,
    openId: { $ne: 'all' },
  });
  const memberships = await em.find(WorkspaceMember, chosen);
  const members = await em.find(Member, {
    id: { $in: memberships.map((membership) => membership.memberId) },
  });
  const openIds = new Map(accounts.map((item) => [item.memberId, item.openId]));
  const names = new Map(members.map((member) => [member.id, member.name]));
  return memberIds.flatMap((id) => {
    const openId = openIds.get(id);
    const name = names.get(id);
    return openId && name ? [{ name, openId }] : [];
  });
}
