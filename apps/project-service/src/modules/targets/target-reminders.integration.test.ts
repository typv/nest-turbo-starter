import { type EntityName, MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { TargetRemindersService } from './target-reminders.service';
import {
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationSubscription,
  Member,
  Target,
  TargetEntry,
  TargetNotificationConfig,
  type TargetReminderEventPayload,
  TargetReminderSettings,
  Workspace,
  WorkspaceLarkIntegration,
  WorkspaceLarkMember,
  WorkspaceMember,
} from '../../data-access';
import { IntegrationDeliveryService } from '../integrations/integration-delivery.service';
import { TARGET_EVENT_TYPES } from '../integrations/integration-event-catalog';
import {
  findTargetRecipients,
  publishTargetEvent,
} from '../integrations/integration-event-publisher';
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

const OWNER = 'member-owner';
/** Hanoi is UTC+7 all year. */
const hanoi = (clock: string) => new Date(`${clock.replace(' ', 'T')}:00+07:00`);

describe('Target reminders', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const dispatch = (clock: string) =>
    new TargetRemindersService(fork()).dispatchDue(hanoi(clock));
  /** Sends to every group linked so far, unless `groupIds` says otherwise. */
  const remind = async (
    targetId: string,
    changes: Partial<TargetNotificationConfig> = {},
  ) => {
    const workspaceId = changes.workspaceId ?? 'workspace-a';
    const em = fork();
    const groups = await em.find(IntegrationSubscription, { workspaceId });
    const config = new TargetNotificationConfig({
      targetId,
      workspaceId,
      groupIds: groups.map((group) => group.id),
      remindersEnabled: true,
      times: ['09:00', '12:00', '17:00'],
      mentionMemberIds: [],
      lastSlot: '2026-12-29 08:59',
      updatedBy: OWNER,
      ...changes,
    });
    await em.persist(config).flush();
    return targetId;
  };
  const addTarget = async (
    label: string,
    changes: Partial<Target> = {},
    achieved = 0,
  ) => {
    const em = fork();
    const target = new Target({
      id: randomUUID(),
      workspaceId: 'workspace-a',
      label,
      unit: 'đ',
      targetValue: '100',
      creatorId: OWNER,
      ...changes,
    });
    em.persist(target);
    if (achieved) {
      em.persist(
        new TargetEntry({
          id: randomUUID(),
          targetId: target.id,
          amount: String(achieved),
          reason: 'Deal',
          occurredAt: new Date(),
          actorId: OWNER,
        }),
      );
    }
    await em.flush();
    return target.id;
  };
  const link = async (
    key: 'a' | 'b' = 'a',
    changes: Partial<IntegrationSubscription> = {},
  ) => {
    const group = telegramSubscription(key, {
      scopeType: 'workspace',
      scopeId: `workspace-${key}`,
      eventFilter: [...TARGET_EVENT_TYPES],
      ...changes,
    });
    await fork().persist(group).flush();
    return group.id;
  };
  const reminders = async () => {
    const events = await fork().find(
      IntegrationEvent,
      { eventType: 'target.reminder' },
      { orderBy: { createdAt: 'asc', id: 'asc' } },
    );
    return events.map((event) => event.payload as TargetReminderEventPayload);
  };
  const lastSlot = async (targetId: string) =>
    (await fork().findOneOrFail(TargetNotificationConfig, { targetId })).lastSlot;
  const recordProgress = async () => {
    const em = fork();
    const groups = await em.find(IntegrationSubscription, {});
    const groupIds = groups.map((group) => group.id);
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
      await findTargetRecipients(em, 'workspace-a', 'target.progress', groupIds),
    );
    await em.flush();
  };
  /** The target each queued reminder is about, per group. */
  const sent = async (status: IntegrationDelivery['status'] = 'pending') => {
    const deliveries = await fork().find(
      IntegrationDelivery,
      { status },
      { orderBy: { createdAt: 'asc', id: 'asc' } },
    );
    const events = await fork().find(IntegrationEvent, {
      id: { $in: deliveries.map((delivery) => delivery.eventId) },
    });
    const byId = new Map(events.map((event) => [event.id, event]));
    return deliveries.map((delivery) => {
      const event = byId.get(delivery.eventId)!;
      const { targetId } = event.payload as Partial<TargetReminderEventPayload>;
      return { group: delivery.subscriptionId, about: targetId ?? event.eventType };
    });
  };

  before(async () => {
    orm = await createIntegrationTestOrm();
    await seedIntegrationFixtures(fork());
    await fork()
      .persist([
        ...['plain', 'left', 'unmapped'].map(
          (id) => new Member({ id, email: `${id}@example.test`, name: id }),
        ),
        new WorkspaceMember({
          id: 'wm-plain',
          workspaceId: 'workspace-a',
          memberId: 'plain',
          role: 'Member',
        }),
        new WorkspaceMember({
          id: 'wm-unmapped',
          workspaceId: 'workspace-a',
          memberId: 'unmapped',
          role: 'Member',
        }),
      ])
      .flush();
  });

  beforeEach(async () => {
    const em = fork();
    for (const entity of [
      IntegrationDelivery,
      IntegrationEvent,
      IntegrationSubscription,
      TargetNotificationConfig,
      TargetReminderSettings,
      WorkspaceLarkIntegration,
      WorkspaceLarkMember,
      TargetEntry,
      Target,
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one connection, one statement at a time
      await em.nativeDelete(entity as EntityName<object>, {});
    }
  });

  after(() => dropIntegrationTestOrm(orm));

  it('reminds of each running target in its own message', async () => {
    await link();
    const label = (message: TargetReminderEventPayload) => message.targets[0].label;
    await remind(await addTarget('Overdue', { dueDate: '2026-12-28' }, 99));
    await remind(await addTarget('Today', { dueDate: '2026-12-29' }));
    await remind(await addTarget('No date'));
    await remind(await addTarget('Reached', { dueDate: '2026-12-01' }, 100));
    await remind(await addTarget('Archived', { archivedAt: new Date() }));
    await addTarget('Never configured');

    await dispatch('2026-12-29 08:59');
    assert.equal((await reminders()).length, 0);
    await dispatch('2026-12-29 09:00');
    const messages = await reminders();
    assert.deepEqual(
      Object.fromEntries(
        messages.map((message) => [
          label(message),
          [
            message.targets.length,
            message.targets[0].achieved,
            message.targets[0].overdue,
          ],
        ]),
      ),
      { Overdue: [1, 99, true], Today: [1, 0, false], 'No date': [1, 0, false] },
    );
    assert.ok(messages.every((message) => message.moreCount === 0));
    assert.ok(messages.every((message) => message.path === '/ws-a/targets'));
    assert.equal(await fork().count(IntegrationDelivery, {}), 3);
  });

  it('never repeats a time, also with two instances or after a restart', async () => {
    await link();
    await remind(await addTarget('Revenue'));
    await Promise.all([dispatch('2026-12-29 09:00'), dispatch('2026-12-29 09:00')]);
    await dispatch('2026-12-29 09:01');
    assert.equal((await reminders()).length, 1);
    await dispatch('2026-12-29 12:00');
    assert.equal((await reminders()).length, 2);
  });

  it('catches up with one message after missing several times', async () => {
    await link();
    const id = await remind(await addTarget('Revenue'), { lastSlot: '2026-12-27 17:00' });
    await dispatch('2026-12-29 13:00');
    assert.equal((await reminders()).length, 1);
    assert.equal(await lastSlot(id), '2026-12-29 12:00');
  });

  it('keeps the newest reminder of each target while a group is unreachable', async () => {
    const group = await link();
    const first = await remind(await addTarget('Revenue'));
    const second = await remind(await addTarget('Customers'));
    for (const time of ['09:00', '12:00', '17:00']) {
      // oxlint-disable-next-line no-await-in-loop -- times pass one after another
      await dispatch(`2026-12-29 ${time}`);
      // oxlint-disable-next-line no-await-in-loop -- recorded between the reminders
      await recordProgress();
    }
    assert.deepEqual(
      (await sent()).map((message) => message.about).sort(),
      [first, second, 'target.progress', 'target.progress', 'target.progress'].sort(),
    );
    assert.ok((await sent()).every((message) => message.group === group));
    const cancelled = await fork().find(IntegrationDelivery, { status: 'cancelled' });
    assert.deepEqual(
      cancelled.map((delivery) => delivery.lastErrorCode),
      Array.from({ length: 4 }, () => 'superseded'),
    );
  });

  it('leaves a reminder alone while the bot is sending it', async () => {
    await link();
    // The lease is checked against the time of the reminder, so use the real clock.
    const now = new Date();
    const past = { times: ['00:00'], lastSlot: '2000-01-01 00:00' };
    await remind(await addTarget('Revenue'), past);
    await new TargetRemindersService(fork()).dispatchDue(now);
    const claimed = await new IntegrationDeliveryService(fork()).claim({
      channel: 'telegram',
      workerId: 'worker',
      limit: 5,
      leaseSeconds: 60,
    });
    assert.equal(claimed.bundles.length, 1);
    await fork().nativeUpdate(TargetNotificationConfig, {}, { lastSlot: past.lastSlot });
    await new TargetRemindersService(fork()).dispatchDue(now);
    assert.equal(await fork().count(IntegrationDelivery, { status: 'pending' }), 2);
  });

  it('skips the time when there is nothing or nobody to remind', async () => {
    const id = await remind(await addTarget('Revenue'));
    await dispatch('2026-12-29 09:00');
    assert.equal(await lastSlot(id), '2026-12-29 09:00');
    // Choosing a group later does not bring back the 09:00 reminder.
    const groupIds = [await link()];
    await fork().nativeUpdate(TargetNotificationConfig, { targetId: id }, { groupIds });
    await dispatch('2026-12-29 09:05');
    assert.equal((await reminders()).length, 0);

    // Neither does restoring an archived target.
    await fork().nativeUpdate(Target, { id }, { archivedAt: new Date() });
    await dispatch('2026-12-29 12:00');
    await fork().nativeUpdate(Target, { id }, { archivedAt: null });
    await dispatch('2026-12-29 12:05');
    assert.equal((await reminders()).length, 0);
    assert.equal(await lastSlot(id), '2026-12-29 12:00');
  });

  it('ignores targets with reminders off and deleted workspaces', async () => {
    await link();
    await link('b');
    await remind(await addTarget('Revenue'), { remindersEnabled: false });
    const workspaceId = 'workspace-b';
    await remind(await addTarget('Other', { workspaceId }), { workspaceId });
    await dispatch('2026-12-29 09:00');
    assert.deepEqual(
      (await reminders()).map((message) => message.workspaceName),
      ['Workspace b'],
    );

    await fork().nativeUpdate(Workspace, { id: workspaceId }, { deletedAt: new Date() });
    await dispatch('2026-12-29 12:00');
    await fork().nativeUpdate(
      Workspace,
      { id: workspaceId },
      { deletedAt: null },
      { filters: false },
    );
    assert.equal((await reminders()).length, 1);
  });

  it('uses the time zone of the workspace', async () => {
    await link();
    await fork()
      .persist(
        new TargetReminderSettings({
          workspaceId: 'workspace-a',
          timezone: 'Europe/Paris',
          updatedBy: OWNER,
        }),
      )
      .flush();
    const id = await remind(await addTarget('Revenue'));
    // 09:00 in Paris is 15:00 in Hanoi.
    await dispatch('2026-12-29 14:59');
    assert.equal((await reminders()).length, 0);
    await dispatch('2026-12-29 15:00');
    assert.equal((await reminders()).length, 1);
    assert.equal(await lastSlot(id), '2026-12-29 09:00');
  });

  it('reminds each target only in its own groups and at its own times', async () => {
    const sales = await link();
    const support = await link('a', { destinationId: '-1005' });
    const first = await remind(await addTarget('Revenue'), { groupIds: [sales] });
    const second = await remind(await addTarget('Tickets'), {
      groupIds: [support],
      times: ['10:00'],
    });
    await dispatch('2026-12-29 09:00');
    assert.deepEqual(await sent(), [{ group: sales, about: first }]);
    await dispatch('2026-12-29 10:00');
    assert.deepEqual((await sent()).slice(1), [{ group: support, about: second }]);
  });

  it('sends one event to Lark and Telegram groups alike', async () => {
    const telegram = await link();
    const lark = larkSubscription('a');
    await fork()
      .persist([larkIntegration('a'), lark])
      .flush();
    const targetId = await remind(await addTarget('Revenue'));
    await dispatch('2026-12-29 09:00');
    assert.equal((await reminders()).length, 1);
    const groups = (await sent()).map((message) => message.group);
    assert.deepEqual(groups.sort(), [telegram, lark.id].sort());

    await fork().nativeUpdate(WorkspaceLarkIntegration, {}, { enabled: false });
    await fork().nativeUpdate(
      TargetNotificationConfig,
      { targetId },
      { groupIds: [lark.id] },
    );
    await dispatch('2026-12-29 12:00');
    assert.equal((await reminders()).length, 1);
  });

  it('never sends to a group of another workspace', async () => {
    const own = await link();
    const foreign = await link('b');
    await remind(await addTarget('Revenue'), { groupIds: [foreign, own] });
    await dispatch('2026-12-29 09:00');
    assert.deepEqual(
      (await sent()).map((message) => message.group),
      [own],
    );
  });

  it('keeps reminding the remaining groups after one is removed', async () => {
    const removed = await link();
    const remaining = await link('a', { destinationId: '-1005' });
    await remind(await addTarget('Revenue'));
    await fork().nativeDelete(IntegrationSubscription, { id: removed });
    await dispatch('2026-12-29 09:00');
    assert.deepEqual(
      (await sent()).map((message) => message.group),
      [remaining],
    );
  });

  it('mentions the chosen members who are still in the workspace and on Lark', async () => {
    await link();
    const lark = (workspaceId: string, memberId: string) =>
      new WorkspaceLarkMember({
        id: randomUUID(),
        workspaceId,
        memberId,
        openId: `ou_${memberId}`,
      });
    await fork()
      .persist([
        lark('workspace-a', 'plain'),
        lark('workspace-a', OWNER),
        lark('workspace-a', 'left'),
        lark('workspace-b', 'unmapped'),
      ])
      .flush();
    const mentionMemberIds = ['plain', 'left', 'unmapped', OWNER];
    await remind(await addTarget('Revenue'), { mentionMemberIds });
    await dispatch('2026-12-29 09:00');
    const [message] = await reminders();
    assert.deepEqual(message.mentions, [
      { name: 'plain', openId: 'ou_plain' },
      { name: 'Owner Name', openId: `ou_${OWNER}` },
    ]);
  });

  it('never tags the whole group', async () => {
    await link();
    await fork()
      .persist(
        new WorkspaceLarkMember({
          id: randomUUID(),
          workspaceId: 'workspace-a',
          memberId: 'plain',
          openId: 'all',
        }),
      )
      .flush();
    await remind(await addTarget('Revenue'), { mentionMemberIds: ['plain'] });
    await dispatch('2026-12-29 09:00');
    assert.deepEqual((await reminders())[0].mentions, []);
  });

  it('sends the other reminders when one fails', async () => {
    await link();
    const broken = await remind(await addTarget('Broken'), {
      // Not a list, so this reminder throws after it was locked.
      groupIds: {} as unknown as string[],
    });
    const working = await remind(await addTarget('Revenue'));
    const service = new TargetRemindersService(fork());
    const errors: string[] = [];
    Object.assign(service, {
      logger: { error: (message: string) => errors.push(message) },
    });
    await service.dispatchDue(hanoi('2026-12-29 09:00'));
    assert.deepEqual(
      (await reminders()).map((message) => message.targetId),
      [working],
    );
    assert.equal(errors.length, 1);
    assert.ok(errors[0].includes(broken));
    // The failed one is tried again.
    assert.equal(await lastSlot(broken), '2026-12-29 08:59');
  });
});
