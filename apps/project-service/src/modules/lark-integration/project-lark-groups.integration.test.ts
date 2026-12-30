import { type EntityName, MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import type { LarkApiClient } from './lark-api.client';
import { ProjectLarkGroupsService } from './project-lark-groups.service';
import {
  IntegrationSubscription,
  Member,
  WorkspaceLarkIntegration,
  WorkspaceMember,
} from '../../data-access';
import { SERVER_EVENT_TYPES } from '../integrations/integration-event-catalog';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import {
  larkIntegration,
  larkSubscription,
  seedIntegrationFixtures,
} from '../integrations/integration-test-fixtures';
import { WorkspacesService } from '../workspaces/workspaces.service';

const OWNER = 'member-owner';

describe('Project Lark groups', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const lark = {
    listBotChats: async () => [{ chatId: 'oc_ops', name: 'Ops' }],
  } as unknown as LarkApiClient;
  const service = () => {
    const em = fork();
    return new ProjectLarkGroupsService(em, new WorkspacesService(em), lark);
  };

  before(async () => {
    orm = await createIntegrationTestOrm();
    const em = fork();
    await seedIntegrationFixtures(em);
    for (const id of ['plain', 'outsider']) {
      em.persist(new Member({ id, email: `${id}@example.test`, name: id }));
    }
    em.persist(
      new WorkspaceMember({
        id: 'wm-plain',
        workspaceId: 'workspace-a',
        memberId: 'plain',
        role: 'Member',
      }),
    );
    await em.flush();
  });
  after(() => dropIntegrationTestOrm(orm));
  beforeEach(async () => {
    const em = fork();
    await em.nativeDelete(IntegrationSubscription as EntityName<object>, {});
    await em.nativeDelete(WorkspaceLarkIntegration as EntityName<object>, {});
    await em.persist([larkIntegration('a'), larkIntegration('b')]).flush();
  });

  it('links a group for server messages only, apart from the workspace', async () => {
    await fork()
      .persist(larkSubscription('a', { destinationId: 'oc_ops' }))
      .flush();
    const linked = await service().link('project-a', 'oc_ops', OWNER);
    assert.equal(linked.chatTitle, 'Ops');
    assert.deepEqual(linked.eventFilter, [...SERVER_EVENT_TYPES]);
    const row = await fork().findOneOrFail(IntegrationSubscription, { id: linked.id });
    assert.deepEqual(
      [row.channel, row.workspaceId, row.scopeType, row.scopeId, row.destinationId],
      ['lark', 'workspace-a', 'project', 'project-a', 'oc_ops'],
    );
    const again = await service().link('project-a', 'oc_ops', OWNER);
    assert.equal(again.id, linked.id);

    const view = await service().get('project-a', OWNER);
    assert.deepEqual(view, {
      canManage: true,
      configured: true,
      enabled: true,
      subscriptions: [again],
    });
    for (const hidden of ['cli_a', 'ciphertext', 'oc_ops']) {
      assert.ok(!JSON.stringify(view).includes(hidden), hidden);
    }
    const chats = (projectId: string) => service().listChats(projectId, OWNER);
    assert.equal((await chats('project-a')).items[0].linked, true);
    assert.equal((await chats('project-b')).items[0].linked, false);
  });

  it('refuses groups that the bot is not in', async () => {
    await assert.rejects(service().link('project-a', 'oc_other', OWNER), { status: 400 });
  });

  it('pauses and removes only its own groups', async () => {
    const { id } = await service().link('project-a', 'oc_ops', OWNER);
    const change = (projectId: string) =>
      service().update(projectId, id, OWNER, 'disabled');
    await assert.rejects(change('project-b'), { status: 404 });
    await assert.rejects(service().remove('project-b', id, OWNER), { status: 404 });
    assert.equal((await change('project-a')).status, 'disabled');
    await service().remove('project-a', id, OWNER);
    assert.equal(await fork().count(IntegrationSubscription, {}), 0);
  });

  it('is read by those who see the project and changed by its managers', async () => {
    const { id } = await service().link('project-a', 'oc_ops', OWNER);
    const view = await service().get('project-a', 'plain');
    assert.equal(view.canManage, false);
    assert.equal(view.subscriptions.length, 1);
    const attempts = (actorId: string) => [
      service().listChats('project-a', actorId),
      service().link('project-a', 'oc_ops', actorId),
      service().update('project-a', id, actorId, 'disabled'),
      service().remove('project-a', id, actorId),
    ];
    await Promise.all(
      attempts('plain').map((call) => assert.rejects(call, { status: 403 })),
    );
    await Promise.all(
      [service().get('project-a', 'outsider'), ...attempts('outsider')].map((call) =>
        assert.rejects(call, { status: 404 }),
      ),
    );
  });
});
