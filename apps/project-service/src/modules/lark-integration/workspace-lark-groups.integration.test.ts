import { type EntityName, MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { LinkLarkGroupDto } from './dto/link-lark-group.dto';
import { LarkApiClient } from './lark-api.client';
import { LarkIntegrationService } from './lark-integration.service';
import { WorkspaceLarkGroupsService } from './workspace-lark-groups.service';
import {
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationSubscription,
  Member,
  WorkspaceLarkIntegration,
  WorkspaceMember,
} from '../../data-access';
import { TARGET_EVENT_TYPES } from '../integrations/integration-event-catalog';
import {
  findTargetRecipients,
  publishTargetEvent,
} from '../integrations/integration-event-publisher';
import { IntegrationLinkCodeService } from '../integrations/integration-link-code.service';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import {
  larkIntegration,
  larkSubscription,
  seedIntegrationFixtures,
  telegramSubscription,
} from '../integrations/integration-test-fixtures';
import { WorkspaceTelegramIntegrationService } from '../integrations/workspace-telegram-integration.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

const OWNER = 'member-owner';

describe('Workspace Lark groups', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  let chats: { chatId: string; name: string }[];
  let askedApps: string[];
  let larkError: Error | undefined;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const lark = {
    listBotChats: async (integration: WorkspaceLarkIntegration) => {
      askedApps.push(integration.appId);
      if (larkError) throw larkError;
      return chats;
    },
  } as unknown as LarkApiClient;
  const service = () => {
    const em = fork();
    return new WorkspaceLarkGroupsService(em, new WorkspacesService(em), lark);
  };
  const telegram = () => {
    const em = fork();
    return new WorkspaceTelegramIntegrationService(
      em,
      new WorkspacesService(em),
      new IntegrationLinkCodeService(em),
      { get: () => undefined } as unknown as ConfigService,
    );
  };
  const save = async <T extends object>(entity: T) => {
    await fork().persist(entity).flush();
    return entity;
  };
  const stored = () =>
    fork().find(IntegrationSubscription, {}, { orderBy: { createdAt: 'asc' } });

  before(async () => {
    orm = await createIntegrationTestOrm();
    await seedIntegrationFixtures(fork());
    const em = fork();
    for (const [id, role] of [
      ['plain', 'Member'],
      ['guest', 'Guest'],
      ['admin', 'Admin'],
    ] as const) {
      em.persist([
        new Member({ id, email: `${id}@example.test`, name: id }),
        new WorkspaceMember({
          id: `wm-${id}`,
          workspaceId: 'workspace-a',
          memberId: id,
          role,
        }),
      ]);
    }
    await em.flush();
  });

  beforeEach(async () => {
    const em = fork();
    for (const entity of [
      IntegrationDelivery,
      IntegrationEvent,
      IntegrationSubscription,
      WorkspaceLarkIntegration,
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one connection, one statement at a time
      await em.nativeDelete(entity as EntityName<object>, {});
    }
    await em.persist([larkIntegration('a'), larkIntegration('b')]).flush();
    chats = [
      { chatId: 'oc_sales', name: 'Sales' },
      { chatId: 'oc_support', name: 'Support' },
    ];
    askedApps = [];
    larkError = undefined;
  });

  after(() => dropIntegrationTestOrm(orm));

  it('resumes groups that a wrong App Secret stopped once the settings are saved', async () => {
    const stopped = { status: 'needs_config' } as const;
    await save(larkSubscription('a', { ...stopped, lastErrorCode: 'lark_auth' }));
    await save(
      larkSubscription('a', {
        ...stopped,
        lastErrorCode: 'lark_230002',
        destinationId: 'oc_removed',
      }),
    );
    await save(larkSubscription('b', { ...stopped, lastErrorCode: 'lark_auth' }));
    await new LarkIntegrationService(fork(), lark).update('workspace-a', OWNER, {
      appId: 'cli_fixed',
    });
    const byGroup = (await stored()).map((group) => [
      group.destinationId,
      group.status,
      group.lastErrorCode ?? null,
    ]);
    assert.deepEqual(byGroup.sort(), [
      ['oc_a', 'active', null],
      ['oc_b', 'needs_config', 'lark_auth'],
      ['oc_removed', 'needs_config', 'lark_230002'],
    ]);
  });

  it('links a group that the bot is in', async () => {
    const linked = await service().link('ws-a', 'oc_sales', 'admin');
    assert.equal(linked.chatTitle, 'Sales');
    assert.equal(linked.status, 'active');
    assert.deepEqual(linked.eventFilter, [...TARGET_EVENT_TYPES]);
    const [row, ...rest] = await stored();
    assert.equal(rest.length, 0);
    assert.equal(row.id, linked.id);
    assert.deepEqual(
      [row.channel, row.workspaceId, row.scopeType, row.scopeId, row.destinationId],
      ['lark', 'workspace-a', 'workspace', 'workspace-a', 'oc_sales'],
    );
    assert.equal(row.createdBy, 'admin');

    const view = await service().get('workspace-a', OWNER);
    assert.deepEqual(view, { configured: true, enabled: true, subscriptions: [linked] });
    assert.deepEqual(await service().listChats('ws-a', OWNER), {
      items: [
        { chatId: 'oc_sales', name: 'Sales', linked: true },
        { chatId: 'oc_support', name: 'Support', linked: false },
      ],
    });
    assert.deepEqual((await service().listChats('ws-b', OWNER)).items[0].linked, false);
    assert.deepEqual(askedApps, ['cli_a', 'cli_a', 'cli_b']);
    const text = JSON.stringify([linked, view]);
    for (const hidden of ['cli_a', 'ciphertext', 'appId', 'destinationId', 'oc_sales']) {
      assert.ok(!text.includes(hidden), hidden);
    }
  });

  it('rejects groups the bot is not in', async () => {
    await assert.rejects(service().link('ws-a', 'oc_other', OWNER), { status: 400 });
    larkError = new BadRequestException({ message: 'x', errorCode: 'lark_auth' });
    await assert.rejects(service().link('ws-a', 'oc_sales', OWNER), larkError);
    assert.equal((await stored()).length, 0);
  });

  it('needs the Lark app first', async () => {
    await fork().nativeUpdate(
      WorkspaceLarkIntegration,
      { workspaceId: 'workspace-a' },
      { appSecretCiphertext: '', enabled: false },
    );
    await fork().nativeDelete(WorkspaceLarkIntegration, { workspaceId: 'workspace-b' });
    for (const workspace of ['ws-a', 'ws-b']) {
      const calls = [
        service().listChats(workspace, OWNER),
        service().link(workspace, 'oc_sales', OWNER),
      ];
      // oxlint-disable-next-line no-await-in-loop -- each workspace is checked independently
      await Promise.all(calls.map((call) => assert.rejects(call, { status: 400 })));
      // oxlint-disable-next-line no-await-in-loop -- each workspace is checked independently
      const view = await service().get(workspace, OWNER);
      assert.deepEqual(view, { configured: false, enabled: false, subscriptions: [] });
    }
    assert.deepEqual(askedApps, []);
  });

  it('repairs a group that is linked again and keeps its id', async () => {
    const old = await save(
      larkSubscription('a', {
        destinationId: 'oc_sales',
        destinationName: 'Old name',
        status: 'needs_config',
        lastErrorCode: 'lark_230002',
      }),
    );
    const linked = await service().link('ws-a', 'oc_sales', 'admin');
    assert.equal(linked.id, old.id);
    assert.equal(linked.status, 'active');
    assert.equal(linked.lastErrorCode, null);
    assert.equal(linked.chatTitle, 'Sales');
    const [row, ...rest] = await stored();
    assert.equal(rest.length, 0);
    assert.deepEqual([row.id, row.status, row.createdBy], [old.id, 'active', OWNER]);
    assert.deepEqual(row.createdAt, old.createdAt);
  });

  it('links a group once when two requests arrive together', async () => {
    const results = await Promise.all(
      Array.from({ length: 4 }, () => service().link('ws-a', 'oc_sales', OWNER)),
    );
    const rows = await stored();
    assert.equal(rows.length, 1);
    assert.deepEqual([...new Set(results.map(({ id }) => id))], [rows[0].id]);
  });

  it('keeps the same group in two workspaces apart', async () => {
    const a = await service().link('ws-a', 'oc_sales', OWNER);
    const b = await service().link('ws-b', 'oc_sales', OWNER);
    assert.notEqual(a.id, b.id);
    const paused = await service().update('ws-a', a.id, OWNER, 'disabled');
    assert.equal(paused.status, 'disabled');
    assert.equal((await service().get('ws-b', OWNER)).subscriptions[0].status, 'active');
    const foreign = { status: 404, message: 'Group not found' };
    await assert.rejects(service().update('ws-a', b.id, OWNER, 'disabled'), foreign);
    await assert.rejects(service().remove('ws-a', b.id, OWNER), foreign);
    assert.deepEqual(await service().remove('ws-a', a.id, OWNER), { success: true });
    assert.deepEqual(
      (await stored()).map(({ id }) => id),
      [b.id],
    );
  });

  it('keeps Lark and Telegram groups apart', async () => {
    const larkGroup = await save(larkSubscription('a'));
    const telegramGroup = await save(
      telegramSubscription('a', { scopeType: 'workspace', scopeId: 'workspace-a' }),
    );
    const missing = { status: 404 };
    const wrongPath = [
      service().update('ws-a', telegramGroup.id, OWNER, 'disabled'),
      service().remove('ws-a', telegramGroup.id, OWNER),
      telegram().update('ws-a', larkGroup.id, OWNER, 'disabled'),
      telegram().remove('ws-a', larkGroup.id, OWNER),
    ];
    await Promise.all(wrongPath.map((call) => assert.rejects(call, missing)));
    const ids = (view: { subscriptions: { id: string }[] }) =>
      view.subscriptions.map(({ id }) => id);
    assert.deepEqual(ids(await service().get('ws-a', OWNER)), [larkGroup.id]);
    assert.deepEqual(ids(await telegram().list('ws-a', OWNER)), [telegramGroup.id]);
  });

  it('cancels waiting messages when a group is paused', async () => {
    const group = await save(larkSubscription('a'));
    const em = fork();
    publishTargetEvent(
      em,
      {
        workspaceId: 'workspace-a',
        actorId: OWNER,
        eventType: 'target.progress',
        payload: {
          workspaceName: 'Workspace a',
          label: 'Revenue',
          unit: 'đ',
          actorName: 'Owner',
          amount: 1,
          reason: 'Deal',
          achieved: 1,
          total: 100,
          path: '/ws-a/targets',
        },
      },
      await findTargetRecipients(em, 'workspace-a', 'target.progress', [group.id]),
    );
    await em.flush();
    await service().update('ws-a', group.id, OWNER, 'disabled');
    const [delivery] = await fork().find(IntegrationDelivery, {});
    assert.equal(delivery.channel, 'lark');
    assert.equal(delivery.status, 'cancelled');
  });

  it('is managed by owners and admins only', async () => {
    const { id } = await save(larkSubscription('a'));
    for (const [actor, status] of [
      ['plain', 403],
      ['guest', 403],
      ['stranger', 404],
    ] as const) {
      const calls = [
        service().get('workspace-a', actor),
        service().listChats('workspace-a', actor),
        service().link('workspace-a', 'oc_sales', actor),
        service().update('workspace-a', id, actor, 'disabled'),
        service().remove('workspace-a', id, actor),
      ];
      // oxlint-disable-next-line no-await-in-loop -- each actor is checked independently
      await Promise.all(calls.map((call) => assert.rejects(call, { status })));
    }
    assert.deepEqual(askedApps, []);
  });

  it('validates the chat id', async () => {
    const errors = async (chatId: unknown) =>
      (await validate(plainToInstance(LinkLarkGroupDto, { chatId }))).length;
    assert.equal(await errors('oc_1'), 0);
    for (const chatId of ['', 'x'.repeat(256), null, undefined, 1]) {
      // oxlint-disable-next-line no-await-in-loop -- each value is checked independently
      assert.equal(await errors(chatId), 1, String(chatId));
    }
  });
});
