import type { EntityManager } from '@mikro-orm/core';
import { DocumentsAccess } from './documents-access';
import { Member, Team, TeamMember, Workspace, WorkspaceMember } from '../../data-access';

jest.mock('@mikro-orm/core', () => ({ EntityManager: class MockEntityManager {} }));

jest.mock('../../data-access', () => ({
  DocumentFolder: class MockDocumentFolder {},
  Member: class MockMember {},
  Project: class MockProject {},
  ProjectMember: class MockProjectMember {},
  Team: class MockTeam {},
  TeamMember: class MockTeamMember {},
  Workspace: class MockWorkspace {},
  WorkspaceMember: class MockWorkspaceMember {},
  toSafeMember: (member: unknown) => member,
}));

describe('DocumentsAccess creator scope', () => {
  it('does not expose a creator who only belongs to another workspace', async () => {
    const em = {
      findOne: jest.fn(async (entity: unknown) =>
        entity === Workspace ? { id: 'workspace-a', ownerId: 'owner' } : null,
      ),
      find: jest.fn(async (entity: unknown, where: any) => {
        if (entity === WorkspaceMember) return [{ memberId: 'member-a' }];
        if (entity === Team) return [{ id: 'team-a' }];
        if (entity === TeamMember) return [{ memberId: 'team-only' }];
        if (entity === Member) {
          return where.id.$in.map((id: string) => ({ id }));
        }
        return [];
      }),
    } as unknown as EntityManager;
    const access = new DocumentsAccess(em, {} as never);

    const creators = await access.creators(
      { workspaceId: 'workspace-a', projectId: null },
      ['member-a', 'team-only', 'owner', 'outsider'],
    );

    expect([...creators.keys()].sort()).toEqual(['member-a', 'owner', 'team-only']);
  });
});
