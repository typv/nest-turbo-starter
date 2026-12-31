import { PayloadValidationPipe } from '@app/common';
import { EntityManager, MikroORM, RequestContext } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { INestApplication, Inject, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- Nest decorators require reflect metadata.
import 'reflect-metadata';
import request from 'supertest';
import {
  CreateRecurringTaskDto,
  RecurringHistoryQueryDto,
  UpdateRecurringTaskDto,
} from './dto/recurring-task.dto';
import { RecurringCompletionsService } from './recurring-completions.service';
import { RecurringNotificationsService } from './recurring-notifications.service';
import { RecurringTasksAccess } from './recurring-tasks-access';
import { RecurringTasksController } from './recurring-tasks.controller';
import { RecurringTasksService } from './recurring-tasks.service';
import {
  IntegrationSubscription,
  Member,
  RecurringTask,
  RecurringTaskCompletion,
  TargetReminderSettings,
  Workspace,
  WorkspaceMember,
} from '../../data-access';
import { Migration20261231140000 } from '../../database/migrations/Migration20261231140000';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import { TargetNotificationsDto } from '../targets/dto/target-notifications.dto';
import { TargetWorkspaceQueryDto } from '../targets/dto/target.dto';
import { WorkspacesService } from '../workspaces/workspaces.service';

const SECRET = 'circle-local-recurring-test-secret';
const MEMBERS = ['owner', 'admin', 'member', 'guest', 'outsider'] as const;
let orm: MikroORM<PostgreSqlDriver>;

// tsx does not emit Nest's design metadata; declare what the pipe and DI need.
Inject(RecurringTasksService)(RecurringTasksController, undefined, 0);
Inject(RecurringCompletionsService)(RecurringTasksController, undefined, 1);
Inject(RecurringNotificationsService)(RecurringTasksController, undefined, 2);
const paramTypes = (method: string, types: unknown[]) =>
  Reflect.defineMetadata(
    'design:paramtypes',
    types,
    RecurringTasksController.prototype,
    method,
  );
paramTypes('list', [TargetWorkspaceQueryDto, String]);
paramTypes('create', [CreateRecurringTaskDto, String]);
paramTypes('update', [String, UpdateRecurringTaskDto, String]);
paramTypes('saveNotifications', [String, TargetNotificationsDto, String]);
paramTypes('history', [String, RecurringHistoryQueryDto, String]);

const access = (em: EntityManager) =>
  new RecurringTasksAccess(em, new WorkspacesService(em));

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({ secret: SECRET }),
  ],
  controllers: [RecurringTasksController],
  providers: [
    { provide: EntityManager, useFactory: () => orm.em },
    {
      provide: RecurringTasksService,
      useFactory: (em: EntityManager) => new RecurringTasksService(em, access(em)),
      inject: [EntityManager],
    },
    {
      provide: RecurringCompletionsService,
      useFactory: (em: EntityManager) => new RecurringCompletionsService(em, access(em)),
      inject: [EntityManager],
    },
    {
      provide: RecurringNotificationsService,
      useFactory: (em: EntityManager) => new RecurringNotificationsService(access(em)),
      inject: [EntityManager],
    },
    {
      provide: JwtStrategy,
      useFactory: () =>
        new JwtStrategy({
          get: (key: string) => (key === 'JWT_SECRET' ? SECRET : undefined),
        } as ConfigService),
    },
    {
      provide: APP_GUARD,
      useFactory: (reflector: Reflector) => new JwtAuthGuard(reflector),
      inject: [Reflector],
    },
  ],
})
class RecurringTestModule {}

/** Hanoi is UTC+7 all year. */
const hanoi = (clock: string) => new Date(`${clock.replace(' ', 'T')}:00+07:00`);

describe('Recurring tasks API', () => {
  let app: INestApplication;
  const tokens: Record<string, string> = {};
  const send = (
    member: string,
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
    body?: object,
  ) => {
    const agent = request(app.getHttpServer());
    const call = agent[method](`/recurring-tasks${path}`).set({
      Authorization: `Bearer ${tokens[member]}`,
    });
    return body ? call.send(body) : call;
  };
  const service = () => {
    const em = orm.em.fork();
    return new RecurringTasksService(em, access(em));
  };
  const completions = () => {
    const em = orm.em.fork();
    return new RecurringCompletionsService(em, access(em));
  };
  const vps = {
    workspaceId: 'acme',
    name: 'Pay for the VPS',
    frequency: 'monthly' as const,
    dueDay: 25,
  };
  const create = async (
    changes: Partial<CreateRecurringTaskDto> = {},
    at = '2026-10-01 09:00',
  ) => (await service().create({ ...vps, ...changes }, 'owner', hanoi(at))).id;
  const item = async (id: string, at: string, member = 'member') => {
    const { items } = await service().list('acme', member, hanoi(at));
    const found = items.find((task) => task.id === id);
    assert.ok(found, `task ${id} is missing`);
    return found;
  };

  before(async () => {
    orm = await createIntegrationTestOrm();
    const em = orm.em.fork();
    const workspace = (id: string, ownerId: string) =>
      new Workspace({
        id: `ws-${id}`,
        name: id,
        slug: id,
        ownerId,
        inviteCode: `${id}-invite`,
      });
    const membership = (memberId: string, role: WorkspaceMember['role']) =>
      new WorkspaceMember({
        id: `m-${memberId}`,
        workspaceId: memberId === 'outsider' ? 'ws-other' : 'ws-acme',
        memberId,
        role,
      });
    em.persist([
      ...MEMBERS.map((id) => new Member({ id, email: `${id}@example.test`, name: id })),
      workspace('acme', 'owner'),
      workspace('other', 'outsider'),
      membership('owner', 'Owner'),
      membership('admin', 'Admin'),
      membership('member', 'Member'),
      membership('guest', 'Guest'),
      membership('outsider', 'Owner'),
    ]);
    await em.flush();
    app = await NestFactory.create(RecurringTestModule, { logger: false });
    app.useGlobalPipes(new PayloadValidationPipe());
    app.use((_request: unknown, _response: unknown, next: () => void) =>
      RequestContext.create(orm.em, next),
    );
    await app.init();
    const jwt = app.get(JwtService);
    for (const id of MEMBERS) {
      tokens[id] = jwt.sign({ sub: id, id, email: `${id}@example.test` });
    }
  });

  beforeEach(async () => {
    const em = orm.em.fork();
    await em.nativeDelete(RecurringTaskCompletion, {});
    await em.nativeDelete(RecurringTask, {});
    await em.nativeDelete(TargetReminderSettings, {});
  });

  after(async () => {
    await app?.close();
    await dropIntegrationTestOrm(orm);
  });

  it('keeps every month apart', async () => {
    const id = await create();
    await completions().complete(id, '2026-11', 'member', hanoi('2026-11-24 10:00'));
    const november = await item(id, '2026-11-24 11:00');
    assert.equal(november.current.done, true);
    assert.deepEqual(november.current.completedBy, { id: 'member', name: 'member' });
    assert.deepEqual(
      november.missed.map((state) => state.period),
      ['2026-10'],
    );

    const december = await item(id, '2026-12-01 00:00');
    assert.equal(december.current.period, '2026-12');
    assert.equal(december.current.done, false);
    assert.equal(december.current.overdue, false);

    // Done late, then undone: the other months stay as they are.
    await completions().complete(id, '2026-10', 'admin', hanoi('2026-12-01 09:00'));
    await completions().reopen(id, '2026-10', 'member', hanoi('2026-12-01 09:01'));
    const again = await item(id, '2026-12-26 09:00');
    assert.deepEqual(
      again.missed.map((state) => state.period),
      ['2026-10'],
    );
    assert.equal(again.current.overdue, true);
  });

  it('starts a new day, month and year in the time zone of the workspace', async () => {
    const daily = await create({ frequency: 'daily', dueDay: undefined });
    const monthly = await create();
    const yearly = await create({ frequency: 'yearly', dueMonth: 12, dueDay: 31 });
    const periods = async (at: string) =>
      Promise.all(
        [daily, monthly, yearly].map(async (id) => (await item(id, at)).current.period),
      );
    assert.deepEqual(await periods('2026-12-31 23:59'), [
      '2026-12-31',
      '2026-12',
      '2026',
    ]);
    assert.deepEqual(await periods('2027-01-01 00:00'), [
      '2027-01-01',
      '2027-01',
      '2027',
    ]);

    // It is still the evening of 31 December in Berlin.
    const em = orm.em.fork();
    await em
      .persist(
        new TargetReminderSettings({
          workspaceId: 'ws-acme',
          timezone: 'Europe/Berlin',
          updatedBy: 'owner',
        }),
      )
      .flush();
    assert.deepEqual(await periods('2027-01-01 00:00'), [
      '2026-12-31',
      '2026-12',
      '2026',
    ]);
  });

  it('lets two people complete the same period at the same time', async () => {
    const id = await create();
    const now = hanoi('2026-10-20 09:00');
    await Promise.all([
      completions().complete(id, '2026-10', 'member', now),
      completions().complete(id, '2026-10', 'admin', now),
    ]);
    const [first, ...rest] = await orm.em.fork().find(RecurringTaskCompletion, {});
    assert.equal(rest.length, 0);
    // Completing it once more does not take it over.
    const other = first.completedBy === 'admin' ? 'member' : 'admin';
    await completions().complete(id, '2026-10', other, now);
    const [kept] = await orm.em.fork().find(RecurringTaskCompletion, {});
    assert.equal(kept.completedBy, first.completedBy);
    await completions().reopen(id, '2026-10', 'member', now);
    await completions().reopen(id, '2026-10', 'member', now);
    assert.equal(await orm.em.fork().count(RecurringTaskCompletion, {}), 0);
  });

  it('refuses periods that are not open', async () => {
    const id = await create({}, '2026-10-26 09:00');
    const now = hanoi('2026-12-01 09:00');
    for (const period of ['2026-10', '2027-01', '2026-12-01', '2026', 'x', '2026-13']) {
      // oxlint-disable-next-line no-await-in-loop -- one request after another
      await assert.rejects(completions().complete(id, period, 'member', now), {
        status: 400,
      });
    }
    await completions().complete(id, '2026-11', 'member', now);

    // The next month opens with its reminders, three days before it is due.
    const early = await create({ dueDay: 1 });
    assert.equal((await item(early, '2026-12-28 09:00')).upcoming, null);
    const open = await item(early, '2026-12-29 09:00');
    assert.equal(open.upcoming?.dueDate, '2027-01-01');
    await completions().complete(early, '2027-01', 'member', hanoi('2026-12-29 09:00'));
    assert.equal((await item(early, '2027-01-01 09:00')).current.done, true);
  });

  it('pages through the history, newest first', async () => {
    const id = await create(
      { frequency: 'daily', dueDay: undefined },
      '2026-10-01 09:00',
    );
    await completions().complete(id, '2026-10-05', 'member', hanoi('2026-10-05 09:00'));
    const now = hanoi('2026-11-10 09:00');
    const first = await completions().history(id, undefined, 'member', now);
    assert.equal(first.items.length, 31);
    assert.equal(first.items[0].period, '2026-11-10');
    assert.equal(first.nextBefore, '2026-10-11');
    const second = await completions().history(id, first.nextBefore!, 'member', now);
    assert.deepEqual(
      second.items.filter((state) => state.done).map((state) => state.period),
      ['2026-10-05'],
    );
    assert.equal(second.items.at(-1)?.period, '2026-10-01');
    assert.equal(second.nextBefore, null);
    await assert.rejects(completions().history(id, '2026-10', 'member', now), {
      status: 400,
    });
  });

  it('keeps completed periods when the due day changes, and nothing after a delete', async () => {
    const id = await create();
    await completions().complete(id, '2026-10', 'member', hanoi('2026-10-20 09:00'));
    const patched = await send('admin', 'patch', `/${id}`, { dueDay: 5, note: ' Card ' });
    assert.equal(patched.status, 200, JSON.stringify(patched.body));
    const changed = await item(id, '2026-10-21 09:00');
    assert.equal(changed.current.done, true);
    assert.equal(changed.current.dueDate, '2026-10-05');
    assert.equal(changed.note, 'Card');
    assert.equal((await send('owner', 'delete', `/${id}`)).status, 200);
    assert.equal(await orm.em.fork().count(RecurringTaskCompletion, {}), 0);
    assert.equal((await send('owner', 'get', `/${id}/history`)).status, 404);
  });

  it('validates what is sent', async () => {
    const id = await create();
    const bad: [string, 'post' | 'patch', object][] = [
      ['', 'post', { ...vps, name: '   ' }],
      ['', 'post', { ...vps, name: 'x'.repeat(121) }],
      ['', 'post', { ...vps, frequency: 'weekly' }],
      ['', 'post', { ...vps, dueDay: 32 }],
      ['', 'post', { ...vps, dueDay: '' }],
      ['', 'post', { ...vps, dueDay: null }],
      ['', 'post', { ...vps, dueMonth: 2 }],
      ['', 'post', { ...vps, frequency: 'daily' }],
      ['', 'post', { ...vps, frequency: 'yearly', dueMonth: 4, dueDay: 31 }],
      [`/${id}`, 'patch', { dueDay: null }],
      [`/${id}`, 'patch', { name: null }],
      [`/${id}`, 'patch', { frequency: 'daily' }],
    ];
    for (const [path, method, body] of bad) {
      // oxlint-disable-next-line no-await-in-loop -- one request after another
      const response = await send('owner', method, path, body);
      const isRefused = response.status === 400 || response.status === 422;
      assert.ok(isRefused, `${JSON.stringify(body)} → ${response.status}`);
    }
    const leapDay = { ...vps, frequency: 'yearly', dueMonth: 2, dueDay: 29 };
    assert.equal((await send('owner', 'post', '', leapDay)).status, 201);
  });

  it('lets members complete tasks and only admins change them', async () => {
    const id = await create();
    const settings = {
      groupIds: [],
      remindersEnabled: false,
      times: [],
      mentionMemberIds: [],
    };
    const period = `/${id}/periods/${new Date().toISOString().slice(0, 7)}`;
    const routes: ['get' | 'post' | 'patch' | 'put' | 'delete', string, object?][] = [
      ['get', '?workspaceId=acme'],
      ['get', `/${id}/history`],
      ['put', period],
      ['delete', period],
      ['post', '', vps],
      ['patch', `/${id}`, { name: 'Renamed' }],
      ['put', `/${id}/notifications`, settings],
      ['delete', `/${id}`],
    ];
    const statuses = async (member: string) => {
      const result: number[] = [];
      for (const [method, path, body] of routes) {
        // oxlint-disable-next-line no-await-in-loop -- the last one deletes the task
        result.push((await send(member, method, path, body)).status);
      }
      return result;
    };
    assert.deepEqual(await statuses('outsider'), Array(8).fill(404));
    assert.deepEqual(await statuses('guest'), Array(8).fill(403));
    assert.deepEqual(await statuses('member'), [200, 200, 200, 200, 403, 403, 403, 403]);
    assert.deepEqual(await statuses('admin'), [200, 200, 200, 200, 201, 200, 200, 200]);

    // Outsiders cannot tell a task of another workspace from one that never existed.
    const hidden = await create();
    const [real, missing] = await Promise.all([
      send('outsider', 'get', `/${hidden}/history`),
      send('outsider', 'get', '/none/history'),
    ]);
    assert.equal(real.body.message.replace(hidden, 'none'), missing.body.message);
  });

  it('shows the reminder settings to admins only, without what no longer exists', async () => {
    const id = await create();
    const group = new IntegrationSubscription({
      workspaceId: 'ws-acme',
      scopeType: 'workspace',
      scopeId: 'ws-acme',
      channel: 'telegram',
      destinationId: '-1001',
      eventFilter: [],
      createdBy: 'owner',
    });
    const foreign = new IntegrationSubscription({
      ...group,
      id: undefined as never,
      workspaceId: 'ws-other',
      scopeId: 'ws-other',
    });
    foreign.id = '01941f29-7c00-7000-8000-000000000001';
    await orm.em.fork().persist([group, foreign]).flush();
    const settings = {
      groupIds: [group.id],
      remindersEnabled: true,
      times: ['17:00', '09:00'],
      mentionMemberIds: ['member'],
    };
    const save = (changes: object) =>
      send('owner', 'put', `/${id}/notifications`, { ...settings, ...changes });
    for (const wrong of [
      { times: [] },
      { groupIds: [] },
      { groupIds: [foreign.id] },
      { mentionMemberIds: ['outsider'] },
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one request after another
      assert.equal((await save(wrong)).status, 400, JSON.stringify(wrong));
    }
    assert.equal((await save({})).status, 200);
    const seen = async (member: string) =>
      (await send(member, 'get', '?workspaceId=acme')).body.items[0].notifications;
    assert.equal(await seen('member'), null);
    assert.deepEqual(await seen('admin'), { ...settings, times: ['09:00', '17:00'] });
    await orm.em.fork().nativeDelete(IntegrationSubscription, { id: group.id });
    assert.deepEqual((await seen('admin')).groupIds, []);
  });

  it('migrates up, down and up again', async () => {
    const statements = (direction: 'up' | 'down') => {
      const migration = new Migration20261231140000(
        orm.em.getDriver() as never,
        orm.config as never,
      );
      void migration[direction]();
      return migration.getQueries() as string[];
    };
    const schema = 'recurring_migration_test';
    await orm.em.fork().transactional(async (tx) => {
      const run = (sql: string) =>
        tx.getConnection().execute(sql, [], 'all', tx.getTransactionContext());
      await run(`create schema "${schema}"`);
      await run(`set local search_path to "${schema}"`);
      await run(
        'create table "integration_events" ("id" uuid, "event_type" varchar(255))',
      );
      await run(
        'create table "integration_deliveries" ("event_id" uuid, "status" varchar(255))',
      );
      await run(`
        insert into "integration_events" values
          ('01941f29-7c00-7000-8000-000000000001', 'recurring.reminder'),
          ('01941f29-7c00-7000-8000-000000000002', 'target.reminder')`);
      await run(`
        insert into "integration_deliveries"
        select "id", 'pending' from "integration_events"`);
      for (const direction of ['up', 'down', 'up'] as const) {
        for (const sql of statements(direction)) {
          // oxlint-disable-next-line no-await-in-loop -- statements depend on each other
          await run(sql);
        }
      }
      const deliveries = await run(
        'select "status" from "integration_deliveries" order by "event_id"',
      );
      assert.deepEqual(
        (deliveries as { status: string }[]).map(({ status }) => status),
        ['cancelled', 'pending'],
      );
      const columns = (await run(`
        select "table_name", "column_name", "data_type", "is_nullable"
        from information_schema.columns
        where "table_schema" = '${schema}' and "table_name" like 'recurring%'
        order by 1, 2`)) as object[];
      // The entities create the same tables, so they agree with the migration.
      const expected = (await run(`
        select "table_name", "column_name", "data_type", "is_nullable"
        from information_schema.columns
        where "table_schema" = '${orm.config.get('schema')}' and "table_name" like 'recurring%'
        order by 1, 2`)) as object[];
      assert.deepEqual(columns, expected);
      await run(`drop schema "${schema}" cascade`);
    });
  });
});
