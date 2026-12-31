import { type EntityName, MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { RecurringCompletionsService } from './recurring-completions.service';
import { RecurringNotificationsService } from './recurring-notifications.service';
import { RecurringRemindersService } from './recurring-reminders.service';
import { RecurringTasksAccess } from './recurring-tasks-access';
import { RecurringTasksService } from './recurring-tasks.service';
import {
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationSubscription,
  Member,
  type RecurringReminderEventPayload,
  RecurringTask,
  RecurringTaskCompletion,
  TargetReminderSettings,
  WorkspaceLarkIntegration,
  WorkspaceLarkMember,
  WorkspaceMember,
} from '../../data-access';
import { IntegrationDeliveryService } from '../integrations/integration-delivery.service';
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
import { TargetNotificationsService } from '../targets/target-notifications.service';
import { TargetsAccess } from '../targets/targets-access';
import { WorkspacesService } from '../workspaces/workspaces.service';

const OWNER = 'member-owner';
/** Hanoi is UTC+7 all year. */
const hanoi = (clock: string) => new Date(`${clock.replace(' ', 'T')}:00+07:00`);

describe('Recurring task reminders', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const access = () => {
    const em = fork();
    return new RecurringTasksAccess(em, new WorkspacesService(em));
  };
  const dispatch = (clock: string) =>
    new RecurringRemindersService(fork()).dispatchDue(hanoi(clock));
  const complete = (id: string, period: string, clock: string) =>
    new RecurringCompletionsService(fork(), access()).complete(
      id,
      period,
      OWNER,
      hanoi(clock),
    );
  /** Due on the 25th of each month and reminded at 09:00, unless `changes` says otherwise. */
  const addTask = async (changes: Partial<RecurringTask> = {}) => {
    const workspaceId = changes.workspaceId ?? 'workspace-a';
    const em = fork();
    const groups = await em.find(IntegrationSubscription, { workspaceId });
    const task = new RecurringTask({
      id: randomUUID(),
      workspaceId,
      name: 'Pay for the VPS',
      frequency: 'monthly',
      dueDay: 25,
      firstPeriod: '2026-12',
      groupIds: groups.map((group) => group.id),
      remindersEnabled: true,
      times: ['09:00'],
      lastSlot: '2026-12-01 08:00',
      creatorId: OWNER,
      ...changes,
    });
    await em.persist(task).flush();
    return task.id;
  };
  const link = async (
    key: 'a' | 'b' = 'a',
    changes: Partial<IntegrationSubscription> = {},
  ) => {
    // The default filter of the fixtures knows nothing about recurring tasks.
    const group = telegramSubscription(key, {
      scopeType: 'workspace',
      scopeId: `workspace-${key}`,
      ...changes,
    });
    await fork().persist(group).flush();
    return group.id;
  };
  const queued = async (status: IntegrationDelivery['status'] = 'pending') => {
    const deliveries = await fork().find(
      IntegrationDelivery,
      { status },
      { orderBy: { createdAt: 'asc', id: 'asc' } },
    );
    const events = await fork().find(IntegrationEvent, {});
    const byId = new Map(events.map((event) => [event.id, event]));
    return deliveries.map((delivery) => {
      const payload = byId.get(delivery.eventId)!
        .payload as RecurringReminderEventPayload;
      return { group: delivery.subscriptionId, code: delivery.lastErrorCode, ...payload };
    });
  };
  const summary = async (status?: IntegrationDelivery['status']) =>
    (await queued(status)).map(
      ({ period, overdue }) => `${period}${overdue ? ' late' : ''}`,
    );

  before(async () => {
    orm = await createIntegrationTestOrm();
    await seedIntegrationFixtures(fork());
    await fork()
      .persist([
        ...['plain', 'left', 'unmapped'].map(
          (id) => new Member({ id, email: `${id}@example.test`, name: id }),
        ),
        ...['plain', 'unmapped'].map(
          (memberId) =>
            new WorkspaceMember({
              id: `wm-${memberId}`,
              workspaceId: 'workspace-a',
              memberId,
              role: 'Member',
            }),
        ),
      ])
      .flush();
  });

  beforeEach(async () => {
    const em = fork();
    for (const entity of [
      IntegrationDelivery,
      IntegrationEvent,
      IntegrationSubscription,
      RecurringTaskCompletion,
      RecurringTask,
      TargetReminderSettings,
      WorkspaceLarkIntegration,
      WorkspaceLarkMember,
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one connection, one statement at a time
      await em.nativeDelete(entity as EntityName<object>, {});
    }
  });

  after(() => dropIntegrationTestOrm(orm));

  it('reminds from three days before the due date until the next period takes over', async () => {
    await link();
    await addTask();
    const days: [string, string | undefined][] = [
      ['2026-12-21', undefined],
      ['2026-12-22', '2026-12'],
      ['2026-12-25', '2026-12'],
      ['2026-12-26', '2026-12 late'],
      ['2027-01-02', '2026-12 late'],
      ['2027-01-21', '2026-12 late'],
      ['2027-01-22', '2027-01'],
    ];
    for (const [day, expected] of days) {
      // oxlint-disable-next-line no-await-in-loop -- days pass one after another
      await dispatch(`${day} 09:00`);
      // Unsent reminders are replaced, so only the newest is left.
      // oxlint-disable-next-line no-await-in-loop -- read after each day
      assert.deepEqual(await summary(), expected ? [expected] : [], day);
    }
    const [message] = await queued();
    assert.equal(message.dueDate, '2027-01-25');
    assert.equal(message.path, '/ws-a/recurring-tasks');
  });

  it('reaches groups whose stored filter is older than this event', async () => {
    const group = await link('a', { eventFilter: ['target.reminder'] });
    await addTask();
    await dispatch('2026-12-22 09:00');
    assert.deepEqual(
      (await queued()).map((message) => message.group),
      [group],
    );
  });

  it('only reminds the chosen groups of the same workspace that can receive', async () => {
    const chosen = await link();
    const others = [
      await link('a', { destinationId: '-1009' }),
      await link('a', { destinationId: '-1010', status: 'disabled' }),
      await link('b'),
    ];
    const lark = larkSubscription('a');
    await fork().persist(lark).flush();
    await addTask({ groupIds: [chosen, ...others.slice(1), lark.id, randomUUID()] });
    await dispatch('2026-12-22 09:00');
    // The Lark integration of the workspace is off.
    assert.deepEqual(
      (await queued()).map((message) => message.group),
      [chosen],
    );
    await fork().persist(larkIntegration('a')).flush();
    await dispatch('2026-12-23 09:00');
    assert.deepEqual(
      (await queued()).map((message) => message.group).sort(),
      [chosen, lark.id].sort(),
    );
  });

  it('stays silent once the period is done, and starts again when it is reopened', async () => {
    await link();
    const id = await addTask();
    await complete(id, '2026-12', '2026-12-20 10:00');
    await dispatch('2026-12-22 09:00');
    assert.deepEqual(await summary(), []);
    await new RecurringCompletionsService(fork(), access()).reopen(
      id,
      '2026-12',
      OWNER,
      hanoi('2026-12-22 10:00'),
    );
    // The time that passed while it was done is not made up for.
    await dispatch('2026-12-22 10:01');
    assert.deepEqual(await summary(), []);
    await dispatch('2026-12-23 09:00');
    assert.deepEqual(await summary(), ['2026-12']);
  });

  it('withdraws only the unsent reminder of what was done', async () => {
    await link();
    const done = await addTask();
    const other = await addTask({ name: 'Pay for the domain' });
    await dispatch('2026-12-26 09:00');
    // An earlier period does not touch the reminder of this one.
    await fork().nativeUpdate(RecurringTask, { id: done }, { firstPeriod: '2026-11' });
    await complete(done, '2026-11', '2026-12-26 09:01');
    assert.equal((await queued()).length, 2);
    await complete(done, '2026-12', '2026-12-26 09:02');
    assert.deepEqual(
      (await queued()).map((message) => message.taskId),
      [other],
    );
    assert.deepEqual(
      (await queued('cancelled')).map(({ taskId, code }) => [taskId, code]),
      [[done, 'task_done']],
    );
    await new RecurringTasksService(fork(), access()).remove(other, OWNER);
    assert.deepEqual(await queued(), []);
  });

  it('never repeats a time, also with two instances or after a restart', async () => {
    await link();
    const id = await addTask({ times: ['09:00', '17:00'] });
    await Promise.all([dispatch('2026-12-22 09:00'), dispatch('2026-12-22 09:00')]);
    await dispatch('2026-12-22 09:01');
    assert.equal(await fork().count(IntegrationEvent, {}), 1);
    // Off for days: one message makes up for every missed time.
    await dispatch('2026-12-24 18:00');
    await dispatch('2026-12-24 18:01');
    assert.equal(await fork().count(IntegrationEvent, {}), 2);
    const task = await fork().findOneOrFail(RecurringTask, { id });
    assert.equal(task.lastSlot, '2026-12-24 17:00');
  });

  it('sends one reminder or none when it is completed at the same moment', async () => {
    await link();
    const ids = await Promise.all(Array.from({ length: 5 }, () => addTask()));
    await Promise.all([
      dispatch('2026-12-22 09:00'),
      ...ids.map((id) => complete(id, '2026-12', '2026-12-22 09:00')),
    ]);
    assert.deepEqual(await queued(), []);
  });

  it('is about the day of the reminder when that is handled after midnight', async () => {
    await link();
    const daily = {
      frequency: 'daily' as const,
      dueDay: null,
      firstPeriod: '2026-12-01',
    };
    const id = await addTask({ ...daily, times: ['23:59'] });
    await complete(id, '2026-12-21', '2026-12-21 20:00');
    await dispatch('2026-12-22 00:00');
    assert.deepEqual(await summary(), []);
    await dispatch('2026-12-23 00:00');
    assert.deepEqual(await summary(), ['2026-12-22 late']);
  });

  it('tags people who are in the workspace and have a Lark account', async () => {
    const lark = larkSubscription('a');
    await fork()
      .persist([
        lark,
        larkIntegration('a'),
        ...['plain', 'left'].map(
          (memberId) =>
            new WorkspaceLarkMember({
              id: randomUUID(),
              workspaceId: 'workspace-a',
              memberId,
              openId: `ou_${memberId}`,
            }),
        ),
      ])
      .flush();
    await addTask({ mentionMemberIds: ['plain', 'left', 'unmapped'] });
    await dispatch('2026-12-22 09:00');
    const [message] = await queued();
    assert.deepEqual(message.mentions, [{ name: 'plain', openId: 'ou_plain' }]);
  });

  it('does not send past times after the schedule or the time zone changes', async () => {
    const group = await link();
    const id = await addTask({ remindersEnabled: false, times: [], groupIds: [] });
    const settings = {
      groupIds: [group],
      remindersEnabled: true,
      times: ['09:00'],
      mentionMemberIds: [],
    };
    const save = (times: string[], clock: string) =>
      new RecurringNotificationsService(access()).save(
        id,
        { ...settings, times },
        OWNER,
        hanoi(clock),
      );
    await save(['09:00'], '2026-12-22 10:00');
    await dispatch('2026-12-22 10:01');
    assert.deepEqual(await summary(), []);
    await save(['08:00', '11:00'], '2026-12-22 10:02');
    await dispatch('2026-12-22 10:03');
    assert.deepEqual(await summary(), []);

    // Moving the clock forward must not make 11:00 look missed.
    const em = fork();
    const targets = new TargetsAccess(em, new WorkspacesService(em));
    const saved = await fork().findOneOrFail(RecurringTask, { id });
    await new TargetNotificationsService(em, targets).setTimezone(
      'workspace-a',
      { timezone: 'Asia/Tokyo' },
      OWNER,
    );
    const moved = await fork().findOneOrFail(RecurringTask, { id });
    assert.notEqual(moved.lastSlot, saved.lastSlot);
    assert.deepEqual(moved.times, ['08:00', '11:00']);
  });

  it('follows a Telegram group that gets a new id', async () => {
    const old = await link('a', { destinationId: '-1' });
    const replacement = await link('a', { destinationId: '-1002' });
    const id = await addTask({ groupIds: [old, replacement] });
    const single = await addTask({ groupIds: [old] });
    await new IntegrationDeliveryService(fork()).updateDestination(
      'telegram',
      '-1',
      '-1002',
    );
    for (const taskId of [id, single]) {
      // oxlint-disable-next-line no-await-in-loop -- one read after another
      const task = await fork().findOneOrFail(RecurringTask, { id: taskId });
      assert.deepEqual(task.groupIds, [replacement]);
    }
  });
});
