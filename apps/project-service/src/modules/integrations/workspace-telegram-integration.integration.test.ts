import { type EntityName, MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { ConfigService } from '@nestjs/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { TARGET_EVENT_TYPES } from './integration-event-catalog';
import {
  findTargetRecipients,
  publishIntegrationEvent,
  publishTargetEvent,
} from './integration-event-publisher';
import { IntegrationLinkCodeService } from './integration-link-code.service';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from './integration-test-database';
import {
  larkIntegration,
  larkSubscription,
  seedIntegrationFixtures,
  telegramSubscription,
} from './integration-test-fixtures';
import { ProjectTelegramIntegrationService } from './project-telegram-integration.service';
import { WorkspaceTelegramIntegrationService } from './workspace-telegram-integration.service';
import {
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationLinkCode,
  IntegrationSubscription,
  Member,
  Target,
  TargetEntry,
  TargetNotificationConfig,
  WorkspaceLarkIntegration,
  WorkspaceMember,
} from '../../data-access';
import { TargetEntriesService } from '../targets/target-entries.service';
import { TargetsAccess } from '../targets/targets-access';
import { WorkspacesService } from '../workspaces/workspaces.service';

const OWNER = 'member-owner';
const config = { get: () => 'circle_test_bot' } as unknown as ConfigService;

describe('Workspace Telegram integration', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const build = (
    Service:
      | typeof WorkspaceTelegramIntegrationService
      | typeof ProjectTelegramIntegrationService,
  ) => {
    const em = fork();
    return new Service(
      em,
      new WorkspacesService(em),
      new IntegrationLinkCodeService(em),
      config,
    );
  };
  const service = () =>
    build(WorkspaceTelegramIntegrationService) as WorkspaceTelegramIntegrationService;
  const projectService = () =>
    build(ProjectTelegramIntegrationService) as ProjectTelegramIntegrationService;
  const entries = () => {
    const em = fork();
    return new TargetEntriesService(em, new TargetsAccess(em, new WorkspacesService(em)));
  };
  const consume = (code: string, destinationId: string) =>
    new IntegrationLinkCodeService(fork()).consume({
      channel: 'telegram',
      code,
      destinationId,
      destinationName: 'Team chat',
    });
  const subscribe = async (
    key: 'a' | 'b',
    changes: Partial<IntegrationSubscription> = {},
  ) => {
    const subscription = telegramSubscription(key, {
      scopeType: 'workspace',
      scopeId: `workspace-${key}`,
      eventFilter: [...TARGET_EVENT_TYPES],
      ...changes,
    });
    await fork().persist(subscription).flush();
    return subscription;
  };
  /** Makes these groups follow the target. */
  const follow = async (
    groups: IntegrationSubscription[],
    targetId = 'target-a',
    workspaceId = 'workspace-a',
  ) => {
    const em = fork();
    await em.upsert(TargetNotificationConfig, {
      targetId,
      workspaceId,
      groupIds: groups.map((group) => group.id),
      remindersEnabled: false,
      times: [],
      mentionMemberIds: [],
      lastSlot: '',
      updatedBy: OWNER,
      updatedAt: new Date(),
    });
  };
  const record = (amount: number, targetId = 'target-a', id: string = randomUUID()) =>
    entries().record(
      targetId,
      { id, amount, reason: 'Deal', occurredAt: '2026-12-01T00:00:00Z' },
      OWNER,
    );
  const queued = async () => {
    const em = fork();
    const [events, deliveries] = await Promise.all([
      em.find(IntegrationEvent, {}, { orderBy: { createdAt: 'asc', id: 'asc' } }),
      em.find(IntegrationDelivery, {}),
    ]);
    return { events, deliveries };
  };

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
      IntegrationLinkCode,
      WorkspaceLarkIntegration,
      TargetEntry,
      TargetNotificationConfig,
      Target,
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one connection, one statement at a time
      await em.nativeDelete(entity as EntityName<object>, {});
    }
    em.persist(
      ['a', 'b'].map(
        (key) =>
          new Target({
            id: `target-${key}`,
            workspaceId: `workspace-${key}`,
            label: `Target ${key}`,
            unit: 'đ',
            targetValue: '100',
            creatorId: OWNER,
          }),
      ),
    );
    await em.flush();
  });

  after(() => dropIntegrationTestOrm(orm));

  it('links a group to the workspace with a one-time code', async () => {
    const { code, command, botUsername } = await service().createLinkCode('ws-a', OWNER);
    assert.equal(command, `/link ${code}`);
    assert.equal(botUsername, 'circle_test_bot');
    const linked = { success: true, scopeName: 'Workspace a', scopeType: 'workspace' };
    assert.deepEqual(await consume(code, '-100'), linked);
    // The bot may repeat the command after a restart; another group may not reuse it.
    assert.deepEqual(await consume(code, '-100'), linked);
    assert.equal((await consume(code, '-200')).success, false);

    const { subscriptions } = await service().list('workspace-a', 'admin');
    assert.equal(subscriptions.length, 1);
    assert.equal(subscriptions[0].chatTitle, 'Team chat');
    assert.deepEqual(subscriptions[0].eventFilter, [...TARGET_EVENT_TYPES]);
    // Stored by id, so renaming the workspace's slug keeps the link.
    const [stored] = await fork().find(IntegrationSubscription, {});
    assert.equal(stored.scopeId, 'workspace-a');
    assert.deepEqual((await service().list('workspace-b', OWNER)).subscriptions, []);
  });

  it('is managed by owners and admins only', async () => {
    const { id } = await subscribe('a');
    for (const [actor, status] of [
      ['plain', 403],
      ['guest', 403],
      ['stranger', 404],
    ] as const) {
      const calls = [
        service().list('workspace-a', actor),
        service().createLinkCode('workspace-a', actor),
        service().update('workspace-a', id, actor, 'disabled'),
        service().remove('workspace-a', id, actor),
      ];
      // oxlint-disable-next-line no-await-in-loop -- each actor is checked independently
      await Promise.all(calls.map((call) => assert.rejects(call, { status })));
    }
    await assert.rejects(service().update('workspace-b', id, OWNER, 'disabled'), {
      status: 404,
    });
  });

  it('tells only the active groups that follow the target', async () => {
    const first = await subscribe('a');
    const second = await subscribe('a', { destinationId: '-1009' });
    const paused = await subscribe('a', { destinationId: '-1008', status: 'disabled' });
    const foreign = await subscribe('b');
    await subscribe('a', { destinationId: '-1007' });
    await record(1);
    assert.equal((await queued()).events.length, 0);
    await follow([first, second, paused, foreign]);
    await record(39);

    const { events, deliveries } = await queued();
    assert.equal(events.length, 1);
    assert.equal(events[0].eventType, 'target.progress');
    assert.deepEqual(events[0].payload, {
      workspaceName: 'Workspace a',
      label: 'Target a',
      unit: 'đ',
      actorName: 'Owner Name',
      amount: 39,
      reason: 'Deal',
      achieved: 40,
      total: 100,
      path: '/ws-a/targets',
    });
    assert.deepEqual(
      deliveries.map((delivery) => delivery.subscriptionId).sort(),
      [first.id, second.id].sort(),
    );
  });

  it('announces the target once, also when entries arrive together', async () => {
    await follow([await subscribe('a')]);
    await Promise.all([record(60), record(60), record(60)]);
    const { events } = await queued();
    const totals = events.map((event) => {
      assert.ok('achieved' in event.payload);
      return [event.payload.achieved, event.eventType];
    });
    assert.deepEqual(totals, [
      [60, 'target.progress'],
      [120, 'target.reached'],
      [180, 'target.progress'],
    ]);
  });

  it('stays silent for repeated, deleted and rejected entries', async () => {
    await follow([await subscribe('a')]);
    const id = randomUUID();
    await record(10, 'target-a', id);
    await record(10, 'target-a', id);
    await assert.rejects(record(11, 'target-a', id), { status: 409 });
    await entries().remove('target-a', id, OWNER);
    const { events, deliveries } = await queued();
    assert.equal(events.length, 1);
    assert.equal(deliveries.length, 1);
  });

  it('saves neither entry nor message when the transaction fails', async () => {
    await follow([await subscribe('a')]);
    const em = fork();
    const failing = new TargetEntriesService(
      em,
      new TargetsAccess(em, new WorkspacesService(em)),
    );
    const input = {
      id: randomUUID(),
      amount: 1,
      // Longer than the column: the insert fails.
      reason: 'x'.repeat(300),
      occurredAt: '2026-12-01T00:00:00Z',
    };
    await assert.rejects(failing.record('target-a', input, OWNER));
    assert.equal(await fork().count(TargetEntry, {}), 0);
    assert.equal((await queued()).events.length, 0);
  });

  it('leaves saving to the caller, also when Lark groups are linked', async () => {
    const group = larkSubscription('a');
    await fork().persist(group).flush();
    const em = fork();
    em.persist(larkIntegration('b'));
    publishTargetEvent(
      em,
      {
        workspaceId: 'workspace-a',
        actorId: OWNER,
        eventType: 'target.reminder',
        payload: { workspaceName: 'A', targets: [], moreCount: 0, path: '/a' } as never,
      },
      await findTargetRecipients(em, 'workspace-a', 'target.reminder', [group.id]),
    );
    assert.equal(await fork().count(WorkspaceLarkIntegration, {}), 0);
  });

  it('keeps a group linked to both a project and the workspace apart', async () => {
    const projectCode = await projectService().createLinkCode('project-a', OWNER);
    const workspaceCode = await service().createLinkCode('workspace-a', OWNER);
    assert.equal((await consume(projectCode.code, '-100')).scopeType, 'project');
    assert.equal((await consume(workspaceCode.code, '-100')).scopeType, 'workspace');
    const linked = await fork().find(IntegrationSubscription, { scopeType: 'workspace' });
    await follow(linked);
    const publishIssue = async () => {
      const em = fork();
      await publishIntegrationEvent(em, {
        projectId: 'project-a',
        eventType: 'issue.created',
        actorId: OWNER,
        summary: 'created this issue',
        issue: { identifier: 'A-1', title: 'Issue' },
      });
      await em.flush();
    };
    await record(10);
    await publishIssue();
    assert.equal((await queued()).deliveries.length, 2);

    const project = await projectService().list('project-a', OWNER);
    assert.equal(project.subscriptions.length, 1);
    assert.ok(!project.eventTypes.some((type) => type.startsWith('target.')));
    assert.ok(!project.subscriptions[0].eventFilter.includes('target.progress'));

    const [workspaceGroup] = (await service().list('workspace-a', OWNER)).subscriptions;
    await service().remove('workspace-a', workspaceGroup.id, OWNER);
    await record(10);
    await publishIssue();
    const { events } = await queued();
    assert.deepEqual(events.map((event) => event.eventType).sort(), [
      'issue.created',
      'issue.created',
      'target.progress',
    ]);
  });
});
