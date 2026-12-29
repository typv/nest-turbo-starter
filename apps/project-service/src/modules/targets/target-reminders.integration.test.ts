import { type EntityName, MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { SaveTargetRemindersDto } from './dto/target.dto';
import { TargetReminderSettingsService } from './target-reminder-settings.service';
import { TargetRemindersService } from './target-reminders.service';
import { TargetsAccess } from './targets-access';
import {
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationSubscription,
  Member,
  Target,
  TargetEntry,
  type TargetReminderEventPayload,
  TargetReminderSettings,
  Workspace,
  WorkspaceMember,
} from '../../data-access';
import { IntegrationDeliveryService } from '../integrations/integration-delivery.service';
import { TARGET_EVENT_TYPES } from '../integrations/integration-event-catalog';
import { publishTargetEvent } from '../integrations/integration-event-publisher';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import {
  seedIntegrationFixtures,
  telegramSubscription,
} from '../integrations/integration-test-fixtures';
import { WorkspacesService } from '../workspaces/workspaces.service';

const OWNER = 'member-owner';
/** Hanoi is UTC+7 all year. */
const hanoi = (clock: string) => new Date(`${clock.replace(' ', 'T')}:00+07:00`);

describe('Target reminders', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const settingsService = () => {
    const em = fork();
    return new TargetReminderSettingsService(
      em,
      new TargetsAccess(em, new WorkspacesService(em)),
    );
  };
  const dispatch = (clock: string) =>
    new TargetRemindersService(fork()).dispatchDue(hanoi(clock));
  const schedule = (lastSlot: string, changes: Partial<TargetReminderSettings> = {}) =>
    fork()
      .persist(
        new TargetReminderSettings({
          workspaceId: 'workspace-a',
          enabled: true,
          timezone: 'Asia/Ho_Chi_Minh',
          times: ['09:00', '12:00', '17:00'],
          lastSlot,
          updatedBy: OWNER,
          ...changes,
        }),
      )
      .flush();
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
  };
  const link = (key: 'a' | 'b' = 'a') =>
    fork()
      .persist(
        telegramSubscription(key, {
          scopeType: 'workspace',
          scopeId: `workspace-${key}`,
          eventFilter: [...TARGET_EVENT_TYPES],
        }),
      )
      .flush();
  const reminders = async () => {
    const events = await fork().find(
      IntegrationEvent,
      { eventType: 'target.reminder' },
      { orderBy: { createdAt: 'asc', id: 'asc' } },
    );
    return events.map((event) => event.payload as TargetReminderEventPayload);
  };
  const lastSlot = async (workspaceId = 'workspace-a') =>
    (await fork().findOneOrFail(TargetReminderSettings, { workspaceId })).lastSlot;

  before(async () => {
    orm = await createIntegrationTestOrm();
    await seedIntegrationFixtures(fork());
    await fork()
      .persist([
        new Member({ id: 'plain', email: 'plain@example.test', name: 'plain' }),
        new WorkspaceMember({
          id: 'wm-plain',
          workspaceId: 'workspace-a',
          memberId: 'plain',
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
      TargetReminderSettings,
      TargetEntry,
      Target,
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one connection, one statement at a time
      await em.nativeDelete(entity as EntityName<object>, {});
    }
  });

  after(() => dropIntegrationTestOrm(orm));

  it('sends one message with every running target, the most urgent first', async () => {
    await link();
    await link('b');
    await addTarget('No date');
    await addTarget('Later', { dueDate: '2027-01-31' }, 40);
    await addTarget('Overdue', { dueDate: '2026-12-28' }, 99);
    await addTarget('Today', { dueDate: '2026-12-29' });
    await addTarget('Reached', { dueDate: '2026-12-01' }, 100);
    await addTarget('Archived', { archivedAt: new Date() });
    await addTarget('Elsewhere', { workspaceId: 'workspace-b' });
    await schedule('2026-12-29 08:59');

    await dispatch('2026-12-29 08:59');
    assert.equal((await reminders()).length, 0);
    await dispatch('2026-12-29 09:00');
    const [message, ...others] = await reminders();
    assert.equal(others.length, 0);
    assert.deepEqual(
      message.targets.map(({ label, achieved, overdue }) => [label, achieved, overdue]),
      [
        ['Overdue', 99, true],
        ['Today', 0, false],
        ['Later', 40, false],
        ['No date', 0, false],
      ],
    );
    assert.equal(message.moreCount, 0);
    assert.equal(message.path, '/ws-a/targets');
    assert.equal(await fork().count(IntegrationDelivery, {}), 1);
  });

  it('never repeats a time, also with two instances or after a restart', async () => {
    await link();
    await addTarget('Revenue');
    await schedule('2026-12-29 08:59');
    await Promise.all([dispatch('2026-12-29 09:00'), dispatch('2026-12-29 09:00')]);
    await dispatch('2026-12-29 09:01');
    assert.equal((await reminders()).length, 1);
    await dispatch('2026-12-29 12:00');
    assert.equal((await reminders()).length, 2);
  });

  it('catches up with one message after missing several times', async () => {
    await link();
    await addTarget('Revenue');
    await schedule('2026-12-27 17:00');
    await dispatch('2026-12-29 13:00');
    assert.equal((await reminders()).length, 1);
    assert.equal(await lastSlot(), '2026-12-29 12:00');
  });

  it('keeps only the newest reminder while Telegram is unreachable', async () => {
    await link();
    await addTarget('Revenue');
    await schedule('2026-12-29 08:59');
    await dispatch('2026-12-29 09:00');
    const em = fork();
    await publishTargetEvent(em, {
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
    });
    await em.flush();
    await dispatch('2026-12-29 12:00');
    await dispatch('2026-12-29 17:00');

    const pending = await fork().find(IntegrationDelivery, { status: 'pending' });
    const events = await fork().find(IntegrationEvent, {
      id: { $in: pending.map((delivery) => delivery.eventId) },
    });
    assert.deepEqual(events.map((event) => event.eventType).sort(), [
      'target.progress',
      'target.reminder',
    ]);
    const cancelled = await fork().find(IntegrationDelivery, { status: 'cancelled' });
    assert.deepEqual(
      cancelled.map((delivery) => delivery.lastErrorCode),
      ['superseded', 'superseded'],
    );
  });

  it('leaves a reminder alone while the bot is sending it', async () => {
    await link();
    await addTarget('Revenue');
    // The lease is checked against the time of the reminder, so use the real clock.
    const now = new Date();
    const past = { times: ['00:00'], lastSlot: '2000-01-01 00:00' };
    await schedule(past.lastSlot, past);
    await new TargetRemindersService(fork()).dispatchDue(now);
    const claimed = await new IntegrationDeliveryService(fork()).claim({
      channel: 'telegram',
      workerId: 'worker',
      limit: 5,
      leaseSeconds: 60,
    });
    assert.equal(claimed.bundles.length, 1);
    await fork().nativeUpdate(TargetReminderSettings, {}, { lastSlot: past.lastSlot });
    await new TargetRemindersService(fork()).dispatchDue(now);
    assert.equal(await fork().count(IntegrationDelivery, { status: 'pending' }), 2);
  });

  it('skips the time when there is nothing or nobody to remind', async () => {
    await schedule('2026-12-29 08:59');
    await addTarget('Revenue');
    await dispatch('2026-12-29 09:00');
    assert.equal(await lastSlot(), '2026-12-29 09:00');
    // Linking a group later does not bring back the 09:00 reminder.
    await link();
    await dispatch('2026-12-29 09:05');
    assert.equal((await reminders()).length, 0);

    await fork().nativeDelete(Target, {});
    await dispatch('2026-12-29 12:00');
    assert.equal((await reminders()).length, 0);
    assert.equal(await lastSlot(), '2026-12-29 12:00');
  });

  it('ignores disabled schedules and deleted workspaces', async () => {
    await link();
    await link('b');
    await addTarget('Revenue');
    await addTarget('Other', { workspaceId: 'workspace-b' });
    await schedule('2026-12-29 08:59', { enabled: false });
    await schedule('2026-12-29 08:59', { workspaceId: 'workspace-b' });
    await dispatch('2026-12-29 09:00');
    assert.deepEqual(
      (await reminders()).map((message) => message.workspaceName),
      ['Workspace b'],
    );

    await fork().nativeUpdate(
      Workspace,
      { id: 'workspace-b' },
      { deletedAt: new Date() },
    );
    await dispatch('2026-12-29 12:00');
    await fork().nativeUpdate(
      Workspace,
      { id: 'workspace-b' },
      { deletedAt: null },
      { filters: false },
    );
    assert.equal((await reminders()).length, 1);
  });

  it('starts a saved schedule with the next time, not one already passed', async () => {
    await link();
    await addTarget('Revenue');
    const input = {
      enabled: true,
      timezone: 'Asia/Ho_Chi_Minh',
      times: ['17:30', '00:00'],
    };
    const saved = await settingsService().save('ws-a', input, OWNER);
    assert.deepEqual(saved.times, ['00:00', '17:30']);
    assert.deepEqual(await settingsService().get('workspace-a', OWNER), saved);
    await new TargetRemindersService(fork()).dispatchDue(new Date());
    assert.equal((await reminders()).length, 0);
    // Saving again replaces the schedule; it needs a time only while it is on.
    const empty = { ...input, times: [] };
    await assert.rejects(settingsService().save('ws-a', empty, OWNER), { status: 400 });
    const off = { ...empty, enabled: false };
    await settingsService().save('ws-a', off, OWNER);
    assert.deepEqual(await settingsService().get('ws-a', OWNER), off);
  });

  it('offers defaults and keeps settings to owners and admins', async () => {
    assert.deepEqual(await settingsService().get('ws-a', OWNER), {
      enabled: false,
      timezone: 'Asia/Ho_Chi_Minh',
      times: ['09:00'],
    });
    await assert.rejects(settingsService().get('ws-a', 'plain'), { status: 403 });
    await assert.rejects(settingsService().get('ws-a', 'stranger'), { status: 404 });
  });

  it('validates the schedule', async () => {
    const invalidFields = async (changes: object) => {
      const dto = plainToInstance(SaveTargetRemindersDto, {
        enabled: true,
        timezone: 'Asia/Ho_Chi_Minh',
        times: ['09:00'],
        ...changes,
      });
      return (await validate(dto)).map((error) => error.property);
    };
    assert.deepEqual(await invalidFields({}), []);
    const day = Array.from({ length: 25 }, (_, i) => `10:${String(i).padStart(2, '0')}`);
    for (const times of [['9:00'], ['24:00'], ['09:00', '09:00'], day, '09:00']) {
      // oxlint-disable-next-line no-await-in-loop -- each value is checked independently
      assert.deepEqual(await invalidFields({ times }), ['times'], String(times));
    }
    assert.deepEqual(await invalidFields({ timezone: 'Mars/Base' }), ['timezone']);
    assert.deepEqual(await invalidFields({ enabled: 'false' }), ['enabled']);
  });
});
