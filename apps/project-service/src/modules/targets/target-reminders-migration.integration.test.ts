import { MikroORM } from '@mikro-orm/core';
import { type Migration } from '@mikro-orm/migrations';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import {
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationSubscription,
  Target,
} from '../../data-access';
import { Migration20261229150000 } from '../../database/migrations/Migration20261229150000';
import { Migration20261230120000 } from '../../database/migrations/Migration20261230120000';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import {
  larkSubscription,
  telegramSubscription,
} from '../integrations/integration-test-fixtures';

type MigrationClass = new (...args: ConstructorParameters<typeof Migration>) => Migration;

interface ConfigRow {
  target_id: string;
  workspace_id: string;
  group_ids: string[];
  reminders_enabled: boolean;
  times: string[];
  mention_member_ids: string[];
  last_slot: string;
  updated_by: string;
}

const SAVED_AT = '2026-12-29T10:00:00.000Z';

/** Runs the statements that production runs, inside the isolated test schema. */
describe('Moving the reminder schedule of a workspace to its targets', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const db = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm;
  };
  const execute = <T = unknown>(statements: string[], params: unknown[] = []) =>
    db()
      .em.fork()
      .transactional(async (tx) => {
        await tx.execute(`set local search_path to "${db().config.get('schema')}"`);
        let result: unknown;
        for (const statement of statements) {
          // oxlint-disable-next-line no-await-in-loop -- statements depend on each other
          result = await tx.execute(statement, params);
        }
        return result as T;
      });
  const run = async (Class: MigrationClass, direction: 'up' | 'down') => {
    const migration = new Class(db().driver, db().config);
    await migration[direction]();
    await execute(migration.getQueries().map(String));
  };
  const addSettings = (
    workspaceId: string,
    changes: { enabled?: boolean; times?: string[]; timezone?: string } = {},
  ) =>
    execute(
      [`insert into "target_reminder_settings" values (?, ?, ?, ?::jsonb, ?, ?, ?)`],
      [
        workspaceId,
        changes.enabled ?? true,
        changes.timezone ?? 'Asia/Ho_Chi_Minh',
        JSON.stringify(changes.times ?? ['09:00', '17:00']),
        '2026-12-29 17:00',
        'member-owner',
        SAVED_AT,
      ],
    );
  const settings = () =>
    execute<
      {
        workspace_id: string;
        enabled: boolean;
        timezone: string;
        times: string[];
        last_slot: string;
      }[]
    >([
      `select workspace_id, enabled, timezone, times, last_slot
       from "target_reminder_settings" order by workspace_id`,
    ]);
  const configs = () =>
    execute<ConfigRow[]>([
      `select target_id, workspace_id, group_ids, reminders_enabled, times,
         mention_member_ids, last_slot, updated_by
       from "target_notification_configs" order by target_id`,
    ]);
  const addTarget = (id: string, workspaceId: string, isArchived = false) =>
    db()
      .em.fork()
      .persist(
        new Target({
          id,
          workspaceId,
          label: id,
          unit: 'đ',
          targetValue: '100',
          creatorId: 'creator',
          archivedAt: isArchived ? new Date() : null,
        }),
      )
      .flush();
  const link = async (
    key: 'a' | 'b',
    minute: number,
    changes: Partial<IntegrationSubscription> = {},
  ) => {
    const group = telegramSubscription(key, {
      scopeType: 'workspace',
      scopeId: `workspace-${key}`,
      destinationId: `-100${minute}`,
      createdAt: new Date(Date.UTC(2026, 11, 1, 0, minute)),
      ...changes,
    });
    await db().em.fork().persist(group).flush();
    return group.id;
  };

  before(async () => {
    orm = await createIntegrationTestOrm();
  });

  beforeEach(async () => {
    await db().em.fork().nativeDelete(IntegrationDelivery, {});
    await db().em.fork().nativeDelete(IntegrationEvent, {});
    await db().em.fork().nativeDelete(IntegrationSubscription, {});
    await execute(
      [
        'target_notification_configs',
        'target_reminder_settings',
        'target_entries',
        'targets',
      ].map((table) => `drop table if exists "${table}"`),
    );
    await run(Migration20261229150000, 'up');
  });

  after(() => dropIntegrationTestOrm(orm));

  it('gives every target the schedule and groups of its workspace', async () => {
    const active = await link('a', 1);
    const paused = await link('a', 2, { status: 'disabled' });
    await link('a', 3, { scopeType: 'project', scopeId: 'project-a' });
    const other = await link('b', 4);
    await addTarget('a1', 'workspace-a');
    await addTarget('a2', 'workspace-a', true);
    await addTarget('b1', 'workspace-b');
    await addTarget('c1', 'workspace-c');
    await addTarget('d1', 'workspace-d');
    await addSettings('workspace-a');
    await addSettings('workspace-b', { enabled: false });
    await addSettings('workspace-c', { times: [] });
    await run(Migration20261230120000, 'up');

    const [a1, a2, b1, c1, d1, ...rest] = await configs();
    assert.equal(rest.length, 0);
    assert.deepEqual(a1, {
      target_id: 'a1',
      workspace_id: 'workspace-a',
      group_ids: [active, paused],
      reminders_enabled: true,
      times: ['09:00', '17:00'],
      mention_member_ids: [],
      last_slot: '2026-12-29 17:00',
      updated_by: 'member-owner',
    });
    assert.deepEqual(a2, { ...a1, target_id: 'a2' });
    assert.deepEqual(
      [b1.reminders_enabled, b1.times, b1.group_ids],
      [false, ['09:00', '17:00'], [other]],
    );
    assert.deepEqual([c1.reminders_enabled, c1.times, c1.group_ids], [false, [], []]);
    assert.deepEqual(
      [d1.reminders_enabled, d1.times, d1.last_slot, d1.updated_by],
      [false, [], '', 'creator'],
    );
  });

  it('stops the old schedule and accepts settings with only a time zone', async () => {
    await addSettings('workspace-a');
    await run(Migration20261230120000, 'up');
    await execute([
      `insert into "target_reminder_settings" (workspace_id, timezone, updated_by, updated_at)
       values ('workspace-b', 'Europe/Paris', 'member-owner', now())`,
    ]);
    assert.deepEqual(
      (await settings()).map((row) => [row.workspace_id, row.enabled, row.times]),
      [
        ['workspace-a', false, ['09:00', '17:00']],
        ['workspace-b', false, []],
      ],
    );
  });

  it('restores one schedule with the times of all targets and can run again', async () => {
    await link('a', 1);
    await addTarget('a1', 'workspace-a');
    await addTarget('a2', 'workspace-a');
    await addTarget('a3', 'workspace-a');
    await addTarget('b1', 'workspace-b');
    await addSettings('workspace-a', { timezone: 'Europe/Paris' });
    await run(Migration20261230120000, 'up');
    const update = `update "target_notification_configs" set`;
    await execute([
      `${update} times = '["08:00", "17:00"]', last_slot = '2026-12-30 08:00' where target_id = 'a1'`,
      `${update} times = '["07:00", "08:00"]' where target_id = 'a2'`,
      `${update} times = '["10:00"]', reminders_enabled = false where target_id = 'a3'`,
    ]);
    await run(Migration20261230120000, 'down');

    assert.deepEqual(await settings(), [
      {
        workspace_id: 'workspace-a',
        enabled: true,
        timezone: 'Europe/Paris',
        times: ['07:00', '08:00', '17:00'],
        last_slot: '2026-12-30 08:00',
      },
    ]);
    await run(Migration20261230120000, 'up');
    assert.deepEqual(
      (await configs()).map((row) => [row.target_id, row.times.length]),
      [
        ['a1', 3],
        ['a2', 3],
        ['a3', 3],
        ['b1', 0],
      ],
    );
  });

  it('leaves nothing for Lark to the previous release, which only knows Telegram', async () => {
    await link('a', 1);
    await addTarget('a1', 'workspace-a');
    await addSettings('workspace-a');
    await run(Migration20261230120000, 'up');
    const lark = larkSubscription('a');
    const event = new IntegrationEvent({
      workspaceId: 'workspace-a',
      scopeType: 'workspace',
      scopeId: 'workspace-a',
      eventType: 'target.progress',
      actorId: 'member-owner',
      payload: {} as never,
    });
    await db().em.fork().persist([lark, event]).flush();
    const delivery = new IntegrationDelivery({
      eventId: event.id,
      subscriptionId: lark.id,
      channel: 'lark',
    });
    await db().em.fork().persist(delivery).flush();
    await execute([
      `update "target_notification_configs" set group_ids = '["${lark.id}"]'`,
    ]);
    await run(Migration20261230120000, 'down');

    const em = db().em.fork();
    const groups = await em.find(IntegrationSubscription, {});
    assert.deepEqual(
      Object.fromEntries(groups.map((group) => [group.channel, group.status])),
      { telegram: 'active', lark: 'disabled' },
    );
    const stored = await em.findOneOrFail(IntegrationDelivery, { id: delivery.id });
    assert.equal(stored.status, 'cancelled');
    // Otherwise the old schedule would start reminding the Telegram group.
    assert.deepEqual(
      (await settings()).map((row) => row.enabled),
      [false],
    );
  });
});
