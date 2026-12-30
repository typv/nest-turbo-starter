import { PayloadValidationPipe } from '@app/common';
import { EntityManager, MikroORM, RequestContext } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { INestApplication, Inject, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- Nest decorators require reflect metadata.
import 'reflect-metadata';
import request from 'supertest';
import {
  TargetNotificationsDto,
  TargetTimezoneDto,
} from './dto/target-notifications.dto';
import {
  CreateTargetDto,
  CreateTargetEntryDto,
  ListTargetsQueryDto,
  TargetWorkspaceQueryDto,
  UpdateTargetDto,
} from './dto/target.dto';
import { TargetEntriesService } from './target-entries.service';
import { TargetNotificationsController } from './target-notifications.controller';
import { TargetNotificationsService } from './target-notifications.service';
import { TargetsAccess } from './targets-access';
import { TargetsController } from './targets.controller';
import { TargetsService } from './targets.service';
import {
  IntegrationSubscription,
  Member,
  Workspace,
  WorkspaceMember,
} from '../../data-access';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import { WorkspacesService } from '../workspaces/workspaces.service';

const SECRET = 'circle-local-targets-test-secret';
const MEMBERS = ['owner', 'admin', 'member', 'guest', 'outsider'] as const;
let orm: MikroORM<PostgreSqlDriver>;

// tsx does not emit Nest's design metadata; declare what the pipe and DI need.
Inject(TargetsService)(TargetsController, undefined, 0);
Inject(TargetEntriesService)(TargetsController, undefined, 1);
Inject(TargetNotificationsService)(TargetNotificationsController, undefined, 0);
const paramTypes = (
  method: string,
  types: unknown[],
  controller: object = TargetsController.prototype,
) => Reflect.defineMetadata('design:paramtypes', types, controller, method);
paramTypes('list', [ListTargetsQueryDto, String]);
paramTypes('create', [CreateTargetDto, String]);
paramTypes('update', [String, UpdateTargetDto, String]);
paramTypes('record', [String, CreateTargetEntryDto, String]);
const notifications = TargetNotificationsController.prototype;
paramTypes('list', [TargetWorkspaceQueryDto, String], notifications);
paramTypes(
  'setTimezone',
  [TargetWorkspaceQueryDto, TargetTimezoneDto, String],
  notifications,
);
paramTypes('save', [String, TargetNotificationsDto, String], notifications);

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({ secret: SECRET }),
  ],
  controllers: [TargetNotificationsController, TargetsController],
  providers: [
    { provide: EntityManager, useFactory: () => orm.em },
    {
      provide: TargetsAccess,
      useFactory: (em: EntityManager) => new TargetsAccess(em, new WorkspacesService(em)),
      inject: [EntityManager],
    },
    {
      provide: TargetsService,
      useFactory: (em: EntityManager, access: TargetsAccess) =>
        new TargetsService(em, access),
      inject: [EntityManager, TargetsAccess],
    },
    {
      provide: TargetEntriesService,
      useFactory: (em: EntityManager, access: TargetsAccess) =>
        new TargetEntriesService(em, access),
      inject: [EntityManager, TargetsAccess],
    },
    {
      provide: TargetNotificationsService,
      useFactory: (em: EntityManager, access: TargetsAccess) =>
        new TargetNotificationsService(em, access),
      inject: [EntityManager, TargetsAccess],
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
class TargetsTestModule {}

interface TargetItem {
  id: string;
  achieved: number;
  entryCount: number;
  overdue: boolean;
  archivedAt: string | null;
}

describe('Targets API', () => {
  let app: INestApplication;
  const tokens: Record<string, string> = {};

  const send = (
    member: string,
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
    body?: object,
  ) => {
    const agent = request(app.getHttpServer());
    const call = agent[method](path).set({ Authorization: `Bearer ${tokens[member]}` });
    return body ? call.send(body) : call;
  };

  const revenue = {
    workspaceId: 'acme',
    label: 'Revenue',
    unit: 'đ',
    targetValue: 100,
  };
  const create = async (changes: object = {}) => {
    const response = await send('owner', 'post', '/targets', { ...revenue, ...changes });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body.id as string;
  };
  const entry = (changes: object = {}) => ({
    id: randomUUID(),
    amount: 10,
    reason: 'Contract',
    occurredAt: '2026-12-01T08:00:00.000Z',
    ...changes,
  });
  const record = (targetId: string, body: object, member = 'owner') =>
    send(member, 'post', `/targets/${targetId}/entries`, body);
  const list = async (archived = false) => {
    const response = await send(
      'member',
      'get',
      `/targets?workspaceId=acme&archived=${archived}`,
    );
    assert.equal(response.status, 200, JSON.stringify(response.body));
    return response.body.items as TargetItem[];
  };
  const item = async (id: string) => {
    const found = (await list()).find((target) => target.id === id);
    assert.ok(found, `target ${id} is missing`);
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

    app = await NestFactory.create(TargetsTestModule, { logger: false });
    app.use((_req: unknown, _res: unknown, next: () => void) =>
      RequestContext.create(orm.em, next),
    );
    app.useGlobalPipes(new PayloadValidationPipe());
    // Listening once lets the tests send requests at the same time.
    await app.listen(0, '127.0.0.1');
    const jwt = app.get(JwtService);
    for (const id of MEMBERS) {
      tokens[id] = jwt.sign({ sub: id, email: `${id}@example.test` });
    }
  });

  after(async () => {
    await app?.close();
    await dropIntegrationTestOrm(orm);
  });

  it('adds up entries, also past the target, and keeps their history', async () => {
    const id = await create();
    assert.equal((await record(id, entry({ amount: 70 }))).status, 201);
    const second = entry({
      amount: 60,
      reason: '  Renewal ',
      occurredAt: '2026-12-02T08:00:00Z',
    });
    assert.equal((await record(id, second, 'admin')).status, 201);

    const { achieved, entryCount } = await item(id);
    assert.deepEqual({ achieved, entryCount }, { achieved: 130, entryCount: 2 });
    const history = await send('member', 'get', `/targets/${id}/entries`);
    assert.deepEqual(
      history.body.items.map((row: Record<string, unknown>) => [
        row.amount,
        row.reason,
        row.actorName,
      ]),
      [
        [60, 'Renewal', 'admin'],
        [70, 'Contract', 'owner'],
      ],
    );
  });

  it('counts entries recorded at the same time', async () => {
    const id = await create();
    const responses = await Promise.all(
      Array.from({ length: 8 }, () => record(id, entry())),
    );
    assert.deepEqual([...new Set(responses.map((response) => response.status))], [201]);
    assert.equal((await item(id)).achieved, 80);
  });

  it('counts an entry that is sent again only once', async () => {
    const id = await create();
    const body = entry();
    const responses = await Promise.all([
      record(id, body),
      record(id, body),
      record(id, body),
    ]);
    assert.deepEqual(
      responses.map((response) => response.status),
      [201, 201, 201],
    );
    assert.equal((await item(id)).achieved, 10);
    assert.equal((await record(id, { ...body, amount: 11 })).status, 409);
    assert.equal((await record(await create(), body)).status, 409);
    assert.equal((await item(id)).achieved, 10);
  });

  it('subtracts a deleted entry', async () => {
    const id = await create();
    const mistake = entry({ amount: 90 });
    await record(id, mistake);
    await record(id, entry());
    const other = await create();
    const path = `/targets/${id}/entries/${mistake.id}`;
    assert.equal(
      (await send('owner', 'delete', `/targets/${other}/entries/${mistake.id}`)).status,
      404,
    );
    assert.equal((await send('owner', 'delete', path)).status, 200);
    assert.equal((await item(id)).achieved, 10);
    assert.equal((await send('owner', 'delete', path)).status, 404);
  });

  it('archives and restores a target without losing entries', async () => {
    const id = await create({ dueDate: '2020-02-29' });
    const saved = entry();
    await record(id, saved);
    assert.equal((await item(id)).overdue, true);

    const patch = (body: object) => send('admin', 'patch', `/targets/${id}`, body);
    assert.equal((await patch({ archived: true })).status, 200);
    assert.equal(
      (await list()).some((target) => target.id === id),
      false,
    );
    const archived = (await list(true)).find((target) => target.id === id);
    assert.ok(archived?.archivedAt);
    assert.equal(archived.overdue, false);
    assert.equal(archived.achieved, 10);
    assert.equal((await record(id, entry())).status, 400);
    assert.equal(
      (await send('owner', 'delete', `/targets/${id}/entries/${saved.id}`)).status,
      400,
    );

    assert.equal((await patch({ archived: false, dueDate: null })).status, 200);
    assert.equal((await item(id)).overdue, false);
  });

  it('lets members read, and only owners and admins write', async () => {
    const id = await create();
    const saved = entry();
    await record(id, saved);
    const reads = [`/targets?workspaceId=acme`, `/targets/${id}/entries`];
    const writes = (member: string) => [
      send(member, 'post', '/targets', revenue),
      send(member, 'patch', `/targets/${id}`, { label: 'Taken' }),
      record(id, entry(), member),
      send(member, 'delete', `/targets/${id}/entries/${saved.id}`),
    ];
    const statuses = async (calls: PromiseLike<{ status: number }>[]) => [
      ...new Set((await Promise.all(calls)).map((response) => response.status)),
    ];
    const read = (member: string) => reads.map((path) => send(member, 'get', path));

    assert.deepEqual(await statuses(read('member')), [200]);
    assert.deepEqual(await statuses(writes('member')), [403]);
    assert.deepEqual(await statuses([...read('guest'), ...writes('guest')]), [403]);
    assert.deepEqual(await statuses([...read('outsider'), ...writes('outsider')]), [404]);

    const canManage = async (member: string) =>
      (await send(member, 'get', '/targets?workspaceId=ws-acme')).body.canManage;
    assert.equal(await canManage('admin'), true);
    assert.equal(await canManage('member'), false);
    // The same message for a target that exists elsewhere and one that does not.
    const hidden = await record(id, entry(), 'outsider');
    const missing = await record('nope', entry(), 'outsider');
    assert.equal(
      hidden.body.message.replace(id, ''),
      missing.body.message.replace('nope', ''),
    );
  });

  it('serves the notifications next to the targets', async () => {
    const group = new IntegrationSubscription({
      workspaceId: 'ws-acme',
      scopeType: 'workspace',
      scopeId: 'ws-acme',
      channel: 'telegram',
      destinationId: '-1001',
      createdBy: 'owner',
    });
    await orm.em.fork().persist(group).flush();
    const id = await create();
    const path = `/targets/${id}/notifications`;
    const values = {
      groupIds: [group.id],
      remindersEnabled: true,
      times: ['08:15'],
      mentionMemberIds: ['member'],
    };
    assert.equal((await send('member', 'put', path, values)).status, 403);
    const saved = await send('admin', 'put', path, values);
    assert.deepEqual([saved.status, saved.body], [200, { targetId: id, ...values }]);

    const zone = '/targets/notifications/timezone?workspaceId=acme';
    const timezone = { timezone: 'Europe/Paris' };
    const changed = await send('admin', 'put', zone, timezone);
    assert.deepEqual([changed.status, changed.body], [200, timezone]);
    const listed = await send('admin', 'get', '/targets/notifications?workspaceId=acme');
    assert.deepEqual(listed.body, {
      ...timezone,
      items: [{ targetId: id, ...values }],
    });
    const invalid = await Promise.all([
      send('admin', 'put', path, { ...values, remindersEnabled: 'false' }),
      send('admin', 'put', path, { ...values, groupIds: ['1'] }),
      send('admin', 'put', zone, { timezone: 'Mars/Base' }),
    ]);
    assert.ok(invalid.every(({ status }) => [400, 422].includes(status)));
  });

  it('rejects invalid targets and entries', async () => {
    const isRejected = async (call: PromiseLike<{ status: number }>, label: string) => {
      const { status } = await call;
      assert.ok(status === 400 || status === 422, `${label} returned ${status}`);
    };
    const badTargets = [
      { targetValue: '' },
      { targetValue: null },
      { targetValue: '100' },
      { targetValue: 0 },
      { targetValue: 1.5 },
      { targetValue: 1_000_000_000_001 },
      { label: '   ' },
      { label: 'x'.repeat(81) },
      { unit: 'x'.repeat(25) },
      { dueDate: '2026-02-30' },
      { dueDate: '2026-12' },
    ];
    const id = await create();
    const badEntries = [
      { amount: '' },
      { amount: null },
      { amount: -5 },
      { reason: ' ' },
      { reason: 'x'.repeat(281) },
      { id: 'not-a-uuid' },
      { occurredAt: '2026-12-01' },
      { occurredAt: '2026-12-01T08:00:00' },
      { occurredAt: new Date(Date.now() + 5 * 60_000).toISOString() },
    ];
    await Promise.all([
      ...badTargets.map((changes) =>
        isRejected(
          send('owner', 'post', '/targets', { ...revenue, ...changes }),
          JSON.stringify(changes),
        ),
      ),
      ...badEntries.map((changes) =>
        isRejected(record(id, entry(changes)), JSON.stringify(changes)),
      ),
      isRejected(
        send('owner', 'patch', `/targets/${id}`, { archived: 'false' }),
        'archived as text',
      ),
      isRejected(
        send('owner', 'patch', `/targets/${id}`, { targetValue: null }),
        'null targetValue',
      ),
    ]);
    assert.equal((await item(id)).entryCount, 0);
    assert.equal(
      (await record(id, entry({ amount: 1_000_000_000_000, reason: 'x'.repeat(280) })))
        .status,
      201,
    );
  });
});
