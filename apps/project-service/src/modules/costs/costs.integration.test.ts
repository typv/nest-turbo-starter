import { PayloadValidationPipe } from '@app/common';
import { EntityManager, MikroORM, RequestContext } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { INestApplication, Inject, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- Nest decorators require reflect metadata.
import 'reflect-metadata';
import request from 'supertest';
import { CostsAccess } from './costs-access';
import { CostsController } from './costs.controller';
import { CostsService } from './costs.service';
import {
  CostReportQueryDto,
  CreateCostDto,
  RateWorkspaceDto,
  SetCostPriceDto,
  SetExchangeRateDto,
  UpdateCostDto,
} from './dto/cost.dto';
import { ExchangeRatesController } from './exchange-rates.controller';
import { ExchangeRatesService } from './exchange-rates.service';
import {
  Cost,
  CostPrice,
  Member,
  Project,
  Team,
  TeamMember,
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

const SECRET = 'circle-local-costs-test-secret';
const MEMBERS = ['owner', 'admin', 'member', 'guest', 'teamonly', 'outsider'] as const;
let orm: MikroORM<PostgreSqlDriver>;

// tsx does not emit Nest's design metadata; declare what the pipe and DI need.
Inject(CostsService)(CostsController, undefined, 0);
Inject(ExchangeRatesService)(ExchangeRatesController, undefined, 0);
const paramTypes = (
  method: string,
  types: unknown[],
  controller: { prototype: object } = CostsController,
) => Reflect.defineMetadata('design:paramtypes', types, controller.prototype, method);
paramTypes('setRate', [String, SetExchangeRateDto, String], ExchangeRatesController);
paramTypes('removeRate', [String, RateWorkspaceDto, String], ExchangeRatesController);
paramTypes('report', [CostReportQueryDto, String]);
paramTypes('create', [CreateCostDto, String]);
paramTypes('update', [String, UpdateCostDto, String]);
paramTypes('setPrice', [String, String, SetCostPriceDto, String]);

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({ secret: SECRET }),
  ],
  controllers: [CostsController, ExchangeRatesController],
  providers: [
    { provide: EntityManager, useFactory: () => orm.em },
    {
      provide: WorkspacesService,
      useFactory: (em: EntityManager) => new WorkspacesService(em),
      inject: [EntityManager],
    },
    {
      provide: CostsAccess,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new CostsAccess(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    {
      provide: CostsService,
      useFactory: (em: EntityManager, access: CostsAccess) =>
        new CostsService(em, access),
      inject: [EntityManager, CostsAccess],
    },
    {
      provide: ExchangeRatesService,
      useFactory: (em: EntityManager, access: CostsAccess) =>
        new ExchangeRatesService(em, access),
      inject: [EntityManager, CostsAccess],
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
class CostsTestModule {}

interface ReportItem {
  id: string;
  name: string;
  project: { id: string; name: string; deleted: boolean } | null;
  billing: string;
  startMonth: string;
  startDay: number | null;
  endMonth: string | null;
  endDay: number | null;
  prices: { month: string; amount: number; exchangeRate: number }[];
  monthly: { month: string; vnd: number; priceMonth: string }[];
}

describe('Costs API', () => {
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

  const vps = {
    workspaceId: 'acme',
    projectId: 'project-a',
    name: 'VPS',
    kind: 'monthly',
    month: '2026-01',
    amount: 200,
    currency: 'VND',
  };

  const create = async (changes: object = {}, member = 'owner') => {
    const response = await send(member, 'post', '/costs', { ...vps, ...changes });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body.id as string;
  };

  const report = (member = 'owner', query = 'workspaceId=acme&from=2026-01&to=2026-08') =>
    send(member, 'get', `/costs/report?${query}`);

  const item = async (id: string) => {
    const response = await report();
    assert.equal(response.status, 200, JSON.stringify(response.body));
    const found = (response.body.items as ReportItem[]).find((entry) => entry.id === id);
    assert.ok(found, `cost ${id} is missing from the report`);
    return found;
  };

  const series = async (id: string) => (await item(id)).monthly.map((row) => row.vnd);

  const setPrice = (id: string, month: string, amount: number, scope: string) =>
    send('owner', 'put', `/costs/${id}/prices/${month}`, {
      amount,
      currency: 'VND',
      scope,
    });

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
    const team = (id: string, workspaceId: string) =>
      new Team({ id, name: id, icon: '⚡', color: '#5e6ad2', joined: true, workspaceId });
    const project = (id: string, teamId: string) =>
      new Project({
        id,
        name: id,
        teamId,
        statusId: 'in-progress',
        statusCategory: 'started',
        priorityId: 'no-priority',
        healthId: 'no-update',
        percentComplete: 0,
        icon: 'Cuboid',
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
      team('team-a', 'ws-acme'),
      team('team-other', 'ws-other'),
      new TeamMember({ teamId: 'team-a', memberId: 'teamonly' }),
      project('project-a', 'team-a'),
      project('project-b', 'team-a'),
      project('project-gone', 'team-a'),
      project('project-other', 'team-other'),
    ]);
    await em.flush();

    app = await NestFactory.create(CostsTestModule, { logger: false });
    app.use((_req: unknown, _res: unknown, next: () => void) =>
      RequestContext.create(orm.em, next),
    );
    app.useGlobalPipes(new PayloadValidationPipe());
    // Listening once keeps supertest from closing the server under parallel requests.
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

  it('counts monthly costs from start to end and one-time costs once', async () => {
    const monthly = await create({ month: '2026-02', endMonth: '2026-04' });
    const once = await create({ kind: 'one_time', month: '2026-03', amount: 900 });
    assert.deepEqual(
      (await item(monthly)).monthly.map((row) => row.month),
      ['2026-02', '2026-03', '2026-04'],
    );
    assert.deepEqual((await item(once)).monthly, [
      {
        month: '2026-03',
        vnd: 900,
        priceMonth: '2026-03',
        paidDay: null,
        usedDays: null,
      },
    ]);
  });

  it('counts part of a month by payment day or by days in use', async () => {
    const terms = {
      amount: 3100,
      startDay: 15,
      month: '2026-01',
      endMonth: '2026-03',
      endDay: 10,
    };
    const id = await create(terms);
    assert.deepEqual(await series(id), [3100, 3100]);

    const patch = (changes: object) => send('owner', 'patch', `/costs/${id}`, changes);
    assert.equal((await patch({ billing: 'on_demand' })).status, 200);
    assert.deepEqual(await series(id), [1700, 3100, 1000]);

    assert.equal((await patch({ month: '2026-02', startDay: 28 })).status, 200);
    assert.deepEqual(await series(id), [Math.round(3100 / 28), 1000]);
    const found = await item(id);
    assert.deepEqual(
      [found.billing, found.startMonth, found.startDay, found.endMonth, found.endDay],
      ['on_demand', '2026-02', 28, '2026-03', 10],
    );

    // A client that knows months only ends the cost with its whole last month.
    assert.equal((await patch({ endMonth: '2026-03' })).status, 200);
    assert.equal((await item(id)).endDay, null);
  });

  it('refuses days and billing that do not fit the cost', async () => {
    const id = await create({ startDay: 15 });
    const refused = await Promise.all([
      send('owner', 'post', '/costs', { ...vps, month: '2026-02', startDay: 30 }),
      send('owner', 'post', '/costs', { ...vps, kind: 'one_time', billing: 'on_demand' }),
      send('owner', 'patch', `/costs/${id}`, { endMonth: '2026-02', endDay: 29 }),
      send('owner', 'patch', `/costs/${id}`, { endMonth: '2026-01', endDay: 14 }),
      send('owner', 'patch', `/costs/${id}`, { month: '2026-02', startDay: 31 }),
    ]);
    assert.deepEqual(
      refused.map((response) => response.status),
      Array(5).fill(400),
    );
    await setPrice(id, '2026-04', 300, 'onward');
    const late = await send('owner', 'patch', `/costs/${id}`, { month: '2026-04' });
    assert.equal(late.status, 400);
    assert.deepEqual(await series(id), [200, 200, 200, 300, 300, 300, 300, 300]);
  });

  it('keeps earlier months when the price changes', async () => {
    const id = await create();
    assert.equal((await setPrice(id, '2026-06', 250, 'onward')).status, 200);
    assert.deepEqual(await series(id), [200, 200, 200, 200, 200, 250, 250, 250]);

    assert.equal((await setPrice(id, '2026-03', 999, 'month')).status, 200);
    assert.deepEqual(await series(id), [200, 200, 999, 200, 200, 250, 250, 250]);

    assert.equal((await setPrice(id, '2026-01', 1, 'month')).status, 200);
    assert.deepEqual(await series(id), [1, 200, 999, 200, 200, 250, 250, 250]);

    assert.equal((await setPrice(id, '2025-12', 5, 'month')).status, 400);
    assert.equal((await setPrice(id, '2026-1', 5, 'month')).status, 400);
  });

  it('removes a price change but never the last price', async () => {
    const id = await create();
    await setPrice(id, '2026-05', 300, 'onward');
    const removed = await send('owner', 'delete', `/costs/${id}/prices/2026-05`);
    assert.equal(removed.status, 200, JSON.stringify(removed.body));
    assert.deepEqual(await series(id), Array(8).fill(200));
    assert.equal(
      (await send('owner', 'delete', `/costs/${id}/prices/2026-01`)).status,
      400,
    );
    assert.equal(
      (await send('owner', 'delete', `/costs/${id}/prices/2026-07`)).status,
      404,
    );
  });

  it('keeps both of two concurrent price changes', async () => {
    const id = await create();
    const responses = await Promise.all([
      setPrice(id, '2026-03', 300, 'onward'),
      setPrice(id, '2026-05', 500, 'onward'),
    ]);
    assert.deepEqual(
      responses.map((response) => response.status),
      [200, 200],
    );
    assert.deepEqual(await series(id), [200, 200, 300, 300, 500, 500, 500, 500]);
  });

  it('freezes the exchange rate of earlier months', async () => {
    const id = await create({ amount: 10.5, currency: 'USD', exchangeRate: 25_000 });
    const changed = await send('owner', 'put', `/costs/${id}/prices/2026-07`, {
      amount: 10.5,
      currency: 'USD',
      exchangeRate: 26_000.5,
      scope: 'onward',
    });
    assert.equal(changed.status, 200, JSON.stringify(changed.body));
    const found = await item(id);
    assert.deepEqual(
      found.monthly.map((row) => row.vnd),
      [262_500, 262_500, 262_500, 262_500, 262_500, 262_500, 273_005, 273_005],
    );
    assert.deepEqual(found.prices[0], {
      month: '2026-01',
      amount: 10.5,
      currency: 'USD',
      exchangeRate: 25_000,
    });
  });

  it('renames, ends and resumes a cost', async () => {
    const id = await create();
    const ended = await send('member', 'patch', `/costs/${id}`, {
      name: ' Server ',
      endMonth: '2026-02',
    });
    assert.equal(ended.status, 200, JSON.stringify(ended.body));
    assert.equal((await item(id)).name, 'Server');
    assert.deepEqual(await series(id), [200, 200]);
    assert.equal((await setPrice(id, '2026-03', 1, 'onward')).status, 400);
    assert.equal(
      (await send('owner', 'patch', `/costs/${id}`, { endMonth: '2025-12' })).status,
      400,
    );
    await send('owner', 'patch', `/costs/${id}`, { endMonth: null });
    assert.deepEqual(await series(id), Array(8).fill(200));

    const once = await create({ kind: 'one_time' });
    assert.equal(
      (await send('owner', 'patch', `/costs/${once}`, { endMonth: '2026-05' })).status,
      400,
    );
  });

  it('shows shared costs to workspace managers only', async () => {
    const shared = await create({ projectId: null, name: 'shared-secret' }, 'admin');
    const own = await create({ name: 'project cost' }, 'member');

    for (const manager of ['owner', 'admin']) {
      // oxlint-disable-next-line no-await-in-loop -- one member at a time keeps failures readable
      const response = await report(manager);
      assert.equal(response.body.canManageShared, true);
      assert.match(JSON.stringify(response.body), /shared-secret/);
    }
    const seen = await report('member');
    assert.equal(seen.status, 200);
    assert.equal(seen.body.canManageShared, false);
    assert.doesNotMatch(JSON.stringify(seen.body), /shared-secret/);
    assert.ok((seen.body.items as ReportItem[]).some((entry) => entry.id === own));

    const price = { amount: 1, currency: 'VND', scope: 'onward' };
    const attempts = await Promise.all([
      send('member', 'patch', `/costs/${shared}`, { name: 'x' }),
      send('member', 'put', `/costs/${shared}/prices/2026-01`, price),
      send('member', 'delete', `/costs/${shared}/prices/2026-01`),
      send('member', 'delete', `/costs/${shared}`),
      send('member', 'post', '/costs', { ...vps, projectId: undefined }),
      send('member', 'patch', `/costs/${own}`, { projectId: null }),
    ]);
    assert.deepEqual(
      attempts.map((response) => response.status),
      [404, 404, 404, 404, 403, 403],
    );

    await send('admin', 'patch', `/costs/${shared}`, { projectId: 'project-b' });
    assert.equal((await item(shared)).project?.id, 'project-b');
    await send('admin', 'patch', `/costs/${shared}`, { projectId: null });
    assert.equal((await item(shared)).project, null);
  });

  it('refuses guests with 403 and outsiders with 404 on every route', async () => {
    const id = await create();
    const price = { amount: 1, currency: 'VND', scope: 'onward' };
    const statuses = async (member: string) =>
      (
        await Promise.all([
          report(member),
          send(member, 'post', '/costs', vps),
          send(member, 'patch', `/costs/${id}`, { name: 'x' }),
          send(member, 'put', `/costs/${id}/prices/2026-01`, price),
          send(member, 'delete', `/costs/${id}/prices/2026-01`),
          send(member, 'delete', `/costs/${id}`),
        ])
      ).map((response) => response.status);

    assert.deepEqual(await statuses('guest'), Array(6).fill(403));
    assert.deepEqual(await statuses('teamonly'), Array(6).fill(403));
    assert.deepEqual(await statuses('outsider'), Array(6).fill(404));
    assert.equal((await item(id)).name, 'VPS');
    assert.equal((await request(app.getHttpServer()).get('/costs/report')).status, 401);
  });

  it('refuses projects of another workspace', async () => {
    const id = await create();
    const attempts = await Promise.all([
      send('owner', 'post', '/costs', { ...vps, projectId: 'project-other' }),
      send('owner', 'patch', `/costs/${id}`, { projectId: 'project-other' }),
    ]);
    assert.deepEqual(
      attempts.map((response) => response.status),
      [404, 404],
    );
  });

  it('keeps the past of a deleted project, stops counting and becomes read-only', async () => {
    const id = await create({ projectId: 'project-gone' });
    const em = orm.em.fork();
    await em.nativeUpdate(
      Project,
      { id: 'project-gone' },
      { deletedAt: new Date('2026-03-10T00:00:00Z') },
    );
    const found = await item(id);
    assert.deepEqual(found.project, {
      id: 'project-gone',
      name: 'project-gone',
      deleted: true,
    });
    assert.deepEqual(await series(id), [200, 200, 200]);
    assert.equal((await setPrice(id, '2026-02', 1, 'onward')).status, 400);
    assert.equal((await send('owner', 'delete', `/costs/${id}`)).status, 400);
  });

  it('filters a report by project and limits its range', async () => {
    const id = await create({ projectId: 'project-b' });
    const response = await report(
      'member',
      'workspaceId=ws-acme&from=2026-01&to=2026-02&projectId=project-b',
    );
    const items = response.body.items as ReportItem[];
    assert.ok(items.some((entry) => entry.id === id));
    assert.ok(items.every((entry) => entry.project?.id === 'project-b'));

    const invalid = await Promise.all(
      [
        'workspaceId=acme&from=2026-02&to=2026-01',
        'workspaceId=acme&from=2024-01&to=2026-01',
        'workspaceId=acme&from=0000-01&to=9999-12',
        'workspaceId=acme&from=2026-01',
        'from=2026-01&to=2026-02',
      ].map((query) => report('owner', query)),
    );
    assert.deepEqual(
      invalid.map((result) => result.status),
      [400, 400, 400, 422, 422],
    );
    const longest = await report('owner', 'workspaceId=acme&from=2024-02&to=2026-01');
    assert.equal(longest.status, 200);
  });

  it('converts with the workspace rate of each month', async () => {
    const usd = { amount: 40, currency: 'USD', exchangeRate: null };
    const early = await send('owner', 'post', '/costs', { ...vps, ...usd });
    assert.equal(early.status, 400, 'a price cannot follow rates that do not exist');

    const setRate = (month: string, rate: unknown, scope = 'onward', member = 'owner') =>
      send(member, 'put', `/costs/rates/${month}`, { workspaceId: 'acme', rate, scope });
    const removeRate = (month: string, member = 'owner') =>
      send(member, 'delete', `/costs/rates/${month}?workspaceId=acme`);

    assert.equal((await setRate('2026-02', 25_000)).status, 200);
    assert.equal((await removeRate('2026-02')).status, 400);
    const following = await create(usd);
    const own = await create({ ...usd, exchangeRate: 20_000 });
    assert.deepEqual(await series(following), Array(8).fill(1_000_000));

    const both = await Promise.all([
      setRate('2026-04', 26_000, 'onward', 'admin'),
      setRate('2026-06', 27_500.5, 'month'),
    ]);
    assert.deepEqual(
      both.map((response) => response.status),
      [200, 200],
    );
    const [a, b, c] = [1_000_000, 1_040_000, 1_100_020];
    const seen = await series(following);
    assert.deepEqual(seen.slice(0, 6), [a, a, a, b, b, c]);
    assert.equal((await item(following)).prices[0].exchangeRate, null);
    assert.deepEqual(await series(own), Array(8).fill(800_000));

    assert.equal((await removeRate('2026-04')).status, 200);
    assert.deepEqual((await series(following)).slice(2, 5), [a, a, a]);
    assert.equal((await removeRate('2026-04')).status, 404);

    const memberReport = await report('member');
    assert.equal(memberReport.body.rates[0].month, '2026-02');
    const refused = [
      [403, () => setRate('2026-05', 1, 'onward', 'member')],
      [403, () => removeRate('2026-02', 'member')],
      [403, () => setRate('2026-05', 1, 'onward', 'guest')],
      [404, () => setRate('2026-05', 1, 'onward', 'outsider')],
      [400, () => setRate('2026-5', 1)],
      [422, () => setRate('2026-05', 0)],
      [422, () => setRate('2026-05', '26000')],
      [422, () => setRate('2026-05', null)],
      [422, () => setRate('2026-05', 1, 'always')],
    ] as const;
    for (const [index, [status, call]] of refused.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- one call at a time keeps failures readable
      assert.equal((await call()).status, status, `call ${index}`);
    }
  });

  it('refuses amounts that are too large', async () => {
    const tooLarge = { amount: 100_000_000, currency: 'USD', exchangeRate: 26_000 };
    const response = await send('owner', 'post', '/costs', { ...vps, ...tooLarge });
    assert.equal(response.status, 400);
  });

  it('deletes a cost together with its prices', async () => {
    const id = await create();
    await setPrice(id, '2026-05', 300, 'onward');
    assert.equal((await send('member', 'delete', `/costs/${id}`)).status, 200);
    const em = orm.em.fork();
    assert.equal(await em.count(Cost, { id }), 0);
    assert.equal(await em.count(CostPrice, { costId: id }), 0);
  });
});
