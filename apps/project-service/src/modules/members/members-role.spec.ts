import type { EntityManager } from '@mikro-orm/core';
import { MembersService } from './members.service';
import { Member, Team, TeamMember, Workspace, WorkspaceMember } from '../../data-access';

jest.mock('@mikro-orm/core', () => ({ EntityManager: class MockEntityManager {} }));
jest.mock('../../data-access', () => ({
  Member: class MockMember {},
  Team: class MockTeam {},
  TeamMember: class MockTeamMember {},
  Workspace: class MockWorkspace {},
  WorkspaceInvitation: class MockWorkspaceInvitation {},
  WorkspaceMember: class MockWorkspaceMember {},
}));

// Every self-registered account has the account role "Admin".
const people = [
  { id: 'owner-1', name: 'Owner', role: 'Admin' },
  { id: 'member-1', name: 'Member', role: 'Admin' },
];
const memberships = [
  { workspaceId: 'workspace-1', memberId: 'owner-1', role: 'Owner' },
  { workspaceId: 'workspace-1', memberId: 'member-1', role: 'Member' },
  { workspaceId: 'workspace-2', memberId: 'member-1', role: 'Guest' },
];

function createService() {
  const em = {
    findOne: jest.fn(async (entity: unknown, where: { id?: string }) => {
      if (entity === Workspace) return { id: 'workspace-1', slug: 'acme' };
      return people.find((person) => person.id === where.id) ?? null;
    }),
    find: jest.fn(
      async (entity: unknown, where: { workspaceId?: string; memberId?: string }) => {
        if (entity === Member) return people;
        if (entity === Team || entity === TeamMember) return [];
        if (entity === WorkspaceMember) {
          return memberships.filter(
            (membership) =>
              (!where.workspaceId || membership.workspaceId === where.workspaceId) &&
              (!where.memberId || membership.memberId === where.memberId),
          );
        }
        return [];
      },
    ),
  } as unknown as EntityManager;
  return new MembersService(
    em,
    {} as never,
    {
      getAccessibleWorkspaceIds: jest.fn().mockResolvedValue(['workspace-1']),
      getAccessibleTeamIds: jest.fn().mockResolvedValue([]),
    } as never,
    { getUsersPresence: jest.fn().mockResolvedValue({}) } as never,
  );
}

describe('MembersService reported roles', () => {
  it('lists members with their role in the workspace, not their account role', async () => {
    const members = await createService().findAll('member-1', 'acme');

    expect(members.map(({ id, role }) => [id, role])).toEqual([
      ['owner-1', 'Owner'],
      ['member-1', 'Member'],
    ]);
  });

  it('returns one member with the role held in the requested workspace', async () => {
    const member = await createService().findOne('member-1', 'owner-1', 'acme');

    expect(member.role).toBe('Member');
  });
});
