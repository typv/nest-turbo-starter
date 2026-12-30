import { type EntityName, LockMode, MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import {
  TargetNotificationsDto,
  TargetTimezoneDto,
} from './dto/target-notifications.dto';
import { localClock } from './local-clock';
import { TargetNotificationsService } from './target-notifications.service';
import { TargetRemindersService } from './target-reminders.service';
import { TargetsAccess } from './targets-access';
import {
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationSubscription,
  Member,
  Target,
  TargetNotificationConfig,
  TargetReminderSettings,
  WorkspaceMember,
} from '../../data-access';
import { TARGET_EVENT_TYPES } from '../integrations/integration-event-catalog';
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
const TARGET = 'target-a';
const LONG_AGO = '2000-01-01 00:00';
/** Hanoi is UTC+7 all year. */
const hanoi = (clock: string) => new Date(`${clock.replace(' ', 'T')}:00+07:00`);

describe('Target notifications', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  let groupA: string;
  let groupB: string;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const service = () => {
    const em = fork();
    return new TargetNotificationsService(
      em,
      new TargetsAccess(em, new WorkspacesService(em)),
    );
  };
  const dispatch = (now = new Date()) =>
    new TargetRemindersService(fork()).dispatchDue(now);
  const messages = () => fork().count(IntegrationEvent, {});
  const input = (
    changes: Partial<TargetNotificationsDto> = {},
  ): TargetNotificationsDto => ({
    groupIds: [groupA],
    remindersEnabled: true,
    times: ['00:00'],
    mentionMemberIds: [],
    ...changes,
  });
  const save = (changes: Partial<TargetNotificationsDto> = {}, targetId = TARGET) =>
    service().save(targetId, input(changes), OWNER);
  const slotOf = async (targetId: string) =>
    (await fork().findOneOrFail(TargetNotificationConfig, { targetId })).lastSlot;
  /** Makes today's 00:00 due, as if the check had not run since. */
  const makeDue = (targetId = TARGET) =>
    fork().nativeUpdate(TargetNotificationConfig, { targetId }, { lastSlot: LONG_AGO });
  const link = async (key: 'a' | 'b', changes: Partial<IntegrationSubscription> = {}) => {
    const group = telegramSubscription(key, {
      scopeType: 'workspace',
      scopeId: `workspace-${key}`,
      eventFilter: [...TARGET_EVENT_TYPES],
      ...changes,
    });
    await fork().persist(group).flush();
    return group.id;
  };

  before(async () => {
    orm = await createIntegrationTestOrm();
    await seedIntegrationFixtures(fork());
    const em = fork();
    for (const [id, workspaceId, role] of [
      ['admin', 'workspace-a', 'Admin'],
      ['plain', 'workspace-a', 'Member'],
      ['guest', 'workspace-a', 'Guest'],
      ['outsider', 'workspace-b', 'Member'],
    ] as const) {
      em.persist([
        new Member({ id, email: `${id}@example.test`, name: id }),
        new WorkspaceMember({ id: `wm-${id}`, workspaceId, memberId: id, role }),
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
      TargetNotificationConfig,
      TargetReminderSettings,
      Target,
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one connection, one statement at a time
      await em.nativeDelete(entity as EntityName<object>, {});
    }
    em.persist(
      [
        ['target-a', 'workspace-a'],
        ['target-a2', 'workspace-a'],
        ['target-b', 'workspace-b'],
      ].map(
        ([id, workspaceId]) =>
          new Target({
            id,
            workspaceId,
            label: id,
            unit: 'đ',
            targetValue: '100',
            creatorId: OWNER,
          }),
      ),
    );
    await em.flush();
    groupA = await link('a');
    groupB = await link('b');
  });

  after(() => dropIntegrationTestOrm(orm));

  it('saves, replaces and lists the notifications of each target', async () => {
    const first = await save({
      times: ['17:30', '00:00'],
      mentionMemberIds: ['plain', OWNER],
    });
    assert.deepEqual(first, {
      targetId: TARGET,
      groupIds: [groupA],
      remindersEnabled: true,
      times: ['00:00', '17:30'],
      mentionMemberIds: ['plain', OWNER],
    });
    const second = await save(
      { groupIds: [], remindersEnabled: false, times: [] },
      'target-a2',
    );
    await save({ groupIds: [groupB] }, 'target-b');
    const listed = { timezone: 'Asia/Ho_Chi_Minh', items: [first, second] };
    assert.deepEqual(await service().list('ws-a', OWNER), listed);
    assert.deepEqual(await service().list('workspace-a', 'admin'), listed);

    const replaced = await service().save(TARGET, input({ times: ['12:00'] }), 'admin');
    assert.deepEqual(replaced, { ...first, times: ['12:00'], mentionMemberIds: [] });
    assert.deepEqual((await service().list('ws-a', OWNER)).items, [replaced, second]);
  });

  it('leaves out groups and members that are gone', async () => {
    const gone = await link('a', { destinationId: '-1005' });
    await fork()
      .persist(
        new WorkspaceMember({
          id: 'wm-gone',
          workspaceId: 'workspace-a',
          memberId: 'outsider',
          role: 'Member',
        }),
      )
      .flush();
    await save({ groupIds: [gone, groupA], mentionMemberIds: ['outsider', 'plain'] });
    const em = fork();
    await em.nativeDelete(IntegrationSubscription, { id: gone });
    await em.nativeDelete(WorkspaceMember, { id: 'wm-gone' });
    assert.deepEqual((await service().list('ws-a', OWNER)).items, [
      { ...input({ mentionMemberIds: ['plain'] }), targetId: TARGET },
    ]);
  });

  it('starts with the next time, not one already passed', async () => {
    await save();
    await dispatch();
    assert.equal(await messages(), 0);

    // Tagging someone else keeps the time that is due.
    await makeDue();
    await save({ mentionMemberIds: ['plain'] });
    await dispatch();
    assert.equal(await messages(), 1);

    await makeDue();
    await save({ times: ['00:01', '00:00'] });
    await dispatch();
    assert.equal(await messages(), 1);

    await makeDue();
    const times = ['00:00', '00:01'];
    await save({ times, remindersEnabled: false });
    await makeDue();
    await save({ times });
    await dispatch();
    assert.equal(await messages(), 1);
  });

  it('applies a new time zone to every target of only that workspace', async () => {
    await save();
    await save({ remindersEnabled: false }, 'target-a2');
    await save({ groupIds: [groupB] }, 'target-b');
    await Promise.all([TARGET, 'target-a2', 'target-b'].map((id) => makeDue(id)));

    const timezone = 'Pacific/Honolulu';
    const earliest = localClock(new Date(), timezone);
    const saved = await service().setTimezone('ws-a', { timezone }, 'admin');
    assert.deepEqual(saved, { timezone });
    const slots = await Promise.all([slotOf(TARGET), slotOf('target-a2')]);
    for (const slot of slots) {
      assert.ok(slot >= earliest && slot <= localClock(new Date(), timezone), slot);
    }
    assert.equal(await slotOf('target-b'), LONG_AGO);
    assert.equal((await service().list('ws-a', OWNER)).timezone, timezone);
    assert.equal((await service().list('ws-b', OWNER)).timezone, 'Asia/Ho_Chi_Minh');

    await service().setTimezone('ws-a', { timezone: 'Europe/Paris' }, OWNER);
    await save({ times: ['00:00', '00:01'] });
    assert.ok((await slotOf(TARGET)) <= localClock(new Date(), 'Europe/Paris'));
    await save({ groupIds: [groupB], remindersEnabled: false }, 'target-b');
    await dispatch();
    assert.equal(await messages(), 0);
  });

  it('uses the new time zone when it changes while a reminder is being sent', async () => {
    await save({ times: ['09:00'] });
    const config = { targetId: TARGET };
    await fork().nativeUpdate(TargetNotificationConfig, config, {
      lastSlot: '2026-12-29 08:59',
    });
    let sending: Promise<void> | undefined;
    await fork().transactional(async (tx) => {
      await tx.findOneOrFail(TargetNotificationConfig, config, {
        lockMode: LockMode.PESSIMISTIC_WRITE,
      });
      // Finds the reminder due in Hanoi, then waits for this transaction.
      sending = dispatch(hanoi('2026-12-29 09:00'));
      await sleep(300);
      await tx.upsert(TargetReminderSettings, {
        workspaceId: 'workspace-a',
        timezone: 'Pacific/Honolulu',
        updatedBy: OWNER,
        updatedAt: new Date(),
      });
      await tx.nativeUpdate(TargetNotificationConfig, config, {
        lastSlot: '2026-12-28 16:00',
      });
    });
    await sending;
    assert.equal(await messages(), 0);
    assert.equal(await slotOf(TARGET), '2026-12-28 16:00');
  });

  it('waits for a reminder that is being sent before saving', async () => {
    await save();
    await makeDue();
    const config = { targetId: TARGET };
    let saved = false;
    let saving: Promise<unknown> | undefined;
    await fork().transactional(async (tx) => {
      await tx.findOneOrFail(TargetNotificationConfig, config, {
        lockMode: LockMode.PESSIMISTIC_WRITE,
      });
      saving = save({ remindersEnabled: false }).finally(() => {
        saved = true;
      });
      await sleep(300);
      assert.equal(saved, false);
      await tx.nativeUpdate(TargetNotificationConfig, config, {
        remindersEnabled: false,
        lastSlot: '2099-01-01 00:00',
      });
    });
    await saving;
    // The save saw what was committed meanwhile: off already, so the slot is kept.
    assert.equal(await slotOf(TARGET), '2099-01-01 00:00');
  });

  it('accepts several first saves of a target at once', async () => {
    await Promise.all([save(), save({ times: ['12:00'] }), save({ groupIds: [] })]);
    assert.equal(await fork().count(TargetNotificationConfig, {}), 1);
  });

  it('never sends twice when the time zone changes at the same time', async () => {
    await save();
    for (const timezone of ['Europe/Paris', 'Asia/Ho_Chi_Minh', 'Pacific/Honolulu']) {
      // oxlint-disable-next-line no-await-in-loop -- rounds must not overlap
      await fork().nativeDelete(IntegrationEvent, {});
      // oxlint-disable-next-line no-await-in-loop -- rounds must not overlap
      await makeDue();
      // oxlint-disable-next-line no-await-in-loop -- rounds must not overlap
      await Promise.all([dispatch(), service().setTimezone('ws-a', { timezone }, OWNER)]);
      // oxlint-disable-next-line no-await-in-loop -- rounds must not overlap
      await dispatch();
      // oxlint-disable-next-line no-await-in-loop -- rounds must not overlap
      assert.ok((await messages()) <= 1);
    }
  });

  it('rejects groups and members from elsewhere, and reminders without a time', async () => {
    const projectGroup = await link('a', {
      scopeType: 'project',
      scopeId: 'project-a',
      destinationId: '-1007',
    });
    const invalid: Partial<TargetNotificationsDto>[] = [
      { groupIds: [groupA, groupB] },
      { groupIds: [projectGroup] },
      { groupIds: [randomUUID()] },
      { mentionMemberIds: ['plain', 'outsider'] },
      { times: [] },
    ];
    for (const changes of invalid) {
      // oxlint-disable-next-line no-await-in-loop -- each value is checked independently
      await assert.rejects(save(changes), { status: 400 }, JSON.stringify(changes));
    }
    assert.equal(await fork().count(TargetNotificationConfig, {}), 0);
  });

  it('is managed by owners and admins only', async () => {
    await save();
    for (const [actor, status] of [
      ['plain', 403],
      ['guest', 403],
      ['outsider', 404],
      ['stranger', 404],
    ] as const) {
      const calls = [
        service().list('ws-a', actor),
        service().save(TARGET, input({ times: ['12:00'] }), actor),
        service().setTimezone('ws-a', { timezone: 'Europe/Paris' }, actor),
      ];
      // oxlint-disable-next-line no-await-in-loop -- each actor is checked independently
      await Promise.all(calls.map((call) => assert.rejects(call, { status })));
    }
    // The same answer for a target that exists elsewhere and one that does not.
    const reason = (call: Promise<unknown>) =>
      call.then(
        () => assert.fail('must be rejected'),
        (error: Error) => error.message,
      );
    const hidden = await reason(service().save(TARGET, input(), 'outsider'));
    const missing = await reason(service().save('nope', input(), 'outsider'));
    assert.equal(hidden.replace(TARGET, ''), missing.replace('nope', ''));
    assert.deepEqual((await service().list('ws-a', OWNER)).items[0].times, ['00:00']);
  });

  it('validates the input', async () => {
    const invalidFields = async (changes: object) => {
      const dto = plainToInstance(TargetNotificationsDto, { ...input(), ...changes });
      return (await validate(dto)).map((error) => error.property);
    };
    const many = (length: number) => Array.from({ length }, () => randomUUID());
    const day = Array.from({ length: 25 }, (_, i) => `10:${String(i).padStart(2, '0')}`);
    assert.deepEqual(await invalidFields({}), []);
    assert.deepEqual(await invalidFields({ groupIds: [], times: [] }), []);
    const invalid: [keyof TargetNotificationsDto, unknown[]][] = [
      ['remindersEnabled', ['false', null, undefined]],
      ['times', [['9:00'], ['24:00'], ['09:00', '09:00'], day, '09:00', undefined]],
      ['groupIds', [['nope'], many(51), 'nope', null, undefined]],
      ['mentionMemberIds', [[1], many(51), 'plain', null, undefined]],
    ];
    for (const [field, values] of invalid) {
      for (const value of values) {
        // oxlint-disable-next-line no-await-in-loop -- each value is checked independently
        const fields = await invalidFields({ [field]: value });
        assert.deepEqual(fields, [field], `${field}: ${JSON.stringify(value)}`);
      }
    }
    const zone = (timezone: unknown) =>
      validate(plainToInstance(TargetTimezoneDto, { timezone }));
    assert.equal((await zone('Europe/Paris')).length, 0);
    assert.equal((await zone('Mars/Base')).length, 1);
  });
});
