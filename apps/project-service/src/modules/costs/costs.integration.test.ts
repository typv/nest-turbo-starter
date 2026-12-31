import { PayloadValidationPipe } from '@app/common';
import { AwsS3Service } from '@app/core';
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
import { CostFilesService, MAX_FILES_PER_BILL } from './cost-files.service';
import { CostsAccess } from './costs-access';
import { CostsController } from './costs.controller';
import { CostsService } from './costs.service';
import {
  BillsQueryDto,
  CreateBillFileDto,
  CreateBillsDto,
  RateWorkspaceDto,
  SetExchangeRateDto,
  UpdateBillDto,
} from './dto/cost.dto';
import { ExchangeRatesController } from './exchange-rates.controller';
import { ExchangeRatesService } from './exchange-rates.service';
import {
  CostBill,
  CostBillFile,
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
Inject(CostFilesService)(CostsController, undefined, 1);
Inject(ExchangeRatesService)(ExchangeRatesController, undefined, 0);
const paramTypes = (
  method: string,
  types: unknown[],
  controller: { prototype: object } = CostsController,
) => Reflect.defineMetadata('design:paramtypes', types, controller.prototype, method);
paramTypes('setRate', [String, SetExchangeRateDto, String], ExchangeRatesController);
paramTypes('removeRate', [String, RateWorkspaceDto, String], ExchangeRatesController);
paramTypes('findBills', [BillsQueryDto, String]);
paramTypes('create', [CreateBillsDto, String]);
paramTypes('update', [String, UpdateBillDto, String]);
paramTypes('createUpload', [String, CreateBillFileDto, String]);

/** In-memory stand-in; real storage is exercised against a running service. */
const STORAGE_URL = 'https://storage.test/';
const stored = new Map<string, number>();
const fakeStorage = {
  isConfigured: () => true,
  getPresignedUploadUrl: async (name: string, _type: string, folder: string) => ({
    uploadUrl: `${STORAGE_URL}${folder}/${name}`,
    fileKey: `${folder}/${name}`,
  }),
  getObjectMetadata: async (key: string) => {
    const size = stored.get(key);
    if (size === undefined) throw new Error('NotFound');
    return { size };
  },
  deleteObject: async (key: string) => void stored.delete(key),
  getPresignedDownloadUrl: async (key: string) => `${STORAGE_URL}${key}`,
  getPresignedPreviewUrl: async (key: string) => `${STORAGE_URL}${key}`,
};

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
      useFactory: (em: EntityManager, access: CostsAccess, files: CostFilesService) =>
        new CostsService(em, access, files),
      inject: [EntityManager, CostsAccess, CostFilesService],
    },
    { provide: AwsS3Service, useValue: fakeStorage },
    {
      provide: CostFilesService,
      useFactory: (em: EntityManager, access: CostsAccess, storage: AwsS3Service) =>
        new CostFilesService(em, access, storage),
      inject: [EntityManager, CostsAccess, AwsS3Service],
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

interface Bill {
  id: string;
  month: string;
  paymentDate: string | null;
  name: string;
  note: string | null;
  project: { id: string; name: string; deleted: boolean } | null;
  amount: number;
  currency: string;
  exchangeRate: number | null;
  vnd: number;
  files: { id: string; name: string; contentType: string; fileSize: number }[];
}

describe('Costs API', () => {
  let app: INestApplication;
  const tokens: Record<string, string> = {};

  const send = (
    member: string,
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    body?: object,
  ) => {
    const agent = request(app.getHttpServer());
    const call = agent[method](path).set({ Authorization: `Bearer ${tokens[member]}` });
    return body ? call.send(body) : call;
  };

  const line = { name: 'VPS', amount: 200, currency: 'VND' };
  const body = { workspaceId: 'acme', projectId: 'project-a', month: '2026-01' };

  const create = async (
    {
      projectId = 'project-a',
      month = '2026-01',
      ...changes
    }: Record<string, unknown> = {},
    member = 'owner',
  ) => {
    const response = await send(member, 'post', '/costs/bills', {
      ...body,
      projectId,
      month,
      bills: [{ ...line, ...changes }],
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body.ids[0] as string;
  };

  const list = (member = 'owner', query = 'workspaceId=acme&from=2026-01&to=2026-08') =>
    send(member, 'get', `/costs/bills?${query}`);

  const billOf = async (id: string) => {
    const response = await list();
    assert.equal(response.status, 200, JSON.stringify(response.body));
    const found = (response.body.items as Bill[]).find((bill) => bill.id === id);
    assert.ok(found, `bill ${id} is missing from the period`);
    return found;
  };

  const pdf = { fileName: 'Hoá đơn 12.pdf', contentType: 'application/pdf', fileSize: 9 };

  const attach = async (billId: string, changes: object = {}, size = 10) => {
    const path = `/costs/bills/${billId}/files`;
    const upload = await send('owner', 'post', path, { ...pdf, ...changes });
    assert.equal(upload.status, 201, JSON.stringify(upload.body));
    const key = (upload.body.uploadUrl as string).replace(STORAGE_URL, '');
    stored.set(key, size);
    const id = upload.body.id as string;
    const completed = await send('owner', 'post', `/costs/files/${id}/complete`);
    return { id, key, completed };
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

  it('counts a bill in its own month only', async () => {
    const id = await create({ month: '2026-03', note: ' Invoice 7 ' });
    assert.deepEqual(await billOf(id), {
      id,
      month: '2026-03',
      paymentDate: null,
      name: 'VPS',
      note: 'Invoice 7',
      project: { id: 'project-a', name: 'project-a', deleted: false },
      amount: 200,
      currency: 'VND',
      exchangeRate: 1,
      vnd: 200,
      files: [],
    });
    const later = await list('owner', 'workspaceId=acme&from=2026-04&to=2027-03');
    assert.ok(!(later.body.items as Bill[]).some((bill) => bill.id === id));
  });

  it('records several bills together or none of them', async () => {
    const month = '2026-07';
    const save = (bills: object[]) =>
      send('member', 'post', '/costs/bills', { ...body, month, bills });
    const names = async () =>
      (
        (await list('owner', `workspaceId=acme&from=${month}&to=${month}`)).body
          .items as Bill[]
      ).map((bill) => bill.name);

    const tooLarge = { ...line, name: 'AWS', amount: 2_000_000_000_000 };
    assert.equal((await save([line, tooLarge])).status, 400);
    assert.equal((await save([line, { ...line, name: ' ' }])).status, 422);
    assert.equal((await save([])).status, 422);
    assert.deepEqual(await names(), []);

    const saved = await save([line, { ...line, name: 'AWS' }]);
    assert.equal(saved.status, 201, JSON.stringify(saved.body));
    assert.equal(saved.body.ids.length, 2);
    assert.deepEqual((await names()).toSorted(), ['AWS', 'VPS']);
  });

  it('replaces the details of a bill', async () => {
    const id = await create({ note: 'old' });
    const changes = {
      name: ' Server ',
      amount: 10.5,
      currency: 'USD',
      exchangeRate: 26_000,
      note: '',
      projectId: 'project-b',
      month: '2026-05',
    };
    const updated = await send('member', 'put', `/costs/bills/${id}`, changes);
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    const bill = await billOf(id);
    assert.deepEqual(
      [bill.name, bill.vnd, bill.note, bill.project?.id, bill.month],
      ['Server', 273_000, null, 'project-b', '2026-05'],
    );
    // Without a project the bill would silently become a shared one.
    const { projectId: _projectId, ...incomplete } = changes;
    const refused = await send('owner', 'put', `/costs/bills/${id}`, incomplete);
    assert.equal(refused.status, 422);
  });

  it('keeps the payment date of a bill inside the month it counts in', async () => {
    const save = (paymentDate: unknown) =>
      send('owner', 'post', '/costs/bills', {
        ...body,
        month: '2026-02',
        paymentDate,
        bills: [line],
      });
    assert.equal((await save('2026-03-01')).status, 400);
    assert.equal((await save('2026-02-30')).status, 422);
    const saved = await save('2026-02-28');
    assert.equal(saved.status, 201, JSON.stringify(saved.body));
    const id = saved.body.ids[0] as string;
    assert.equal((await billOf(id)).paymentDate, '2026-02-28');

    const update = async (changes: object) => {
      const response = await send('owner', 'put', `/costs/bills/${id}`, {
        ...line,
        projectId: 'project-a',
        month: '2026-02',
        ...changes,
      });
      assert.equal(response.status, 200, JSON.stringify(response.body));
      const { month, paymentDate } = await billOf(id);
      return [month, paymentDate];
    };
    // Clients that do not know the date must not erase it.
    assert.deepEqual(await update({ amount: 300 }), ['2026-02', '2026-02-28']);
    assert.deepEqual(await update({ month: '2026-04', paymentDate: '2026-04-05' }), [
      '2026-04',
      '2026-04-05',
    ]);
    assert.deepEqual(await update({ month: '2026-05' }), ['2026-05', null]);
  });

  it('shows shared bills and their files to workspace managers only', async () => {
    const shared = await create({ projectId: null, name: 'shared-secret' }, 'admin');
    const own = await create({ name: 'project bill' }, 'member');
    const file = await attach(shared);

    for (const manager of ['owner', 'admin']) {
      // oxlint-disable-next-line no-await-in-loop -- one member at a time keeps failures readable
      const response = await list(manager);
      assert.equal(response.body.canManageShared, true);
      assert.match(JSON.stringify(response.body), /shared-secret/);
    }
    const seen = await list('member');
    assert.equal(seen.status, 200);
    assert.equal(seen.body.canManageShared, false);
    assert.doesNotMatch(JSON.stringify(seen.body), /shared-secret/);
    assert.ok((seen.body.items as Bill[]).some((bill) => bill.id === own));

    const update = { ...line, month: '2026-01', projectId: null };
    const attempts = await Promise.all([
      send('member', 'put', `/costs/bills/${shared}`, update),
      send('member', 'delete', `/costs/bills/${shared}`),
      send('member', 'post', `/costs/bills/${shared}/files`, pdf),
      send('member', 'get', `/costs/files/${file.id}/download`),
      send('member', 'get', `/costs/files/${file.id}/preview`),
      send('member', 'delete', `/costs/files/${file.id}`),
      send('member', 'post', '/costs/bills', { ...body, projectId: null, bills: [line] }),
      send('member', 'put', `/costs/bills/${own}`, update),
    ]);
    assert.deepEqual(
      attempts.map((response) => response.status),
      [404, 404, 404, 404, 404, 404, 403, 403],
    );
  });

  it('refuses guests with 403 and outsiders with 404 on every route', async () => {
    const id = await create();
    const file = await attach(id);
    const statuses = async (member: string) =>
      (
        await Promise.all([
          list(member),
          send(member, 'post', '/costs/bills', { ...body, bills: [line] }),
          send(member, 'put', `/costs/bills/${id}`, { ...body, ...line }),
          send(member, 'delete', `/costs/bills/${id}`),
          send(member, 'post', `/costs/bills/${id}/files`, pdf),
          send(member, 'post', `/costs/files/${file.id}/complete`),
          send(member, 'get', `/costs/files/${file.id}/download`),
          send(member, 'get', `/costs/files/${file.id}/preview`),
          send(member, 'delete', `/costs/files/${file.id}`),
        ])
      ).map((response) => response.status);

    assert.deepEqual(await statuses('guest'), Array(9).fill(403));
    assert.deepEqual(await statuses('teamonly'), Array(9).fill(403));
    assert.deepEqual(await statuses('outsider'), Array(9).fill(404));
    assert.equal((await billOf(id)).files.length, 1);
    assert.equal((await request(app.getHttpServer()).get('/costs/bills')).status, 401);
  });

  it('refuses projects of another workspace', async () => {
    const id = await create();
    const other = { ...body, projectId: 'project-other' };
    const attempts = await Promise.all([
      send('owner', 'post', '/costs/bills', { ...other, bills: [line] }),
      send('owner', 'put', `/costs/bills/${id}`, { ...other, ...line }),
    ]);
    assert.deepEqual(
      attempts.map((response) => response.status),
      [404, 404],
    );
  });

  it('attaches files, opens them and deletes them with the bill', async () => {
    const id = await create();
    const [first, second] = [
      await attach(id),
      await attach(id, { fileName: 'a.zip', contentType: 'application/zip' }),
    ];
    assert.equal(first.completed.status, 201, JSON.stringify(first.completed.body));
    assert.deepEqual((await billOf(id)).files, [
      {
        id: first.id,
        name: 'Hoá đơn 12.pdf',
        contentType: 'application/pdf',
        fileSize: 10,
      },
      { id: second.id, name: 'a.zip', contentType: 'application/zip', fileSize: 10 },
    ]);
    const open = (kind: string, fileId: string) =>
      send('member', 'get', `/costs/files/${fileId}/${kind}`);
    assert.equal(
      (await open('download', first.id)).body.downloadUrl,
      `${STORAGE_URL}${first.key}`,
    );
    assert.equal(
      (await open('preview', first.id)).body.previewUrl,
      `${STORAGE_URL}${first.key}`,
    );
    assert.equal((await open('preview', second.id)).status, 400);

    assert.equal(
      (await send('member', 'delete', `/costs/files/${second.id}`)).status,
      200,
    );
    assert.equal(stored.has(second.key), false);
    assert.equal((await billOf(id)).files.length, 1);

    assert.equal((await send('member', 'delete', `/costs/bills/${id}`)).status, 200);
    assert.equal(stored.has(first.key), false);
    const em = orm.em.fork();
    assert.equal(await em.count(CostBill, { id }), 0);
    assert.equal(await em.count(CostBillFile, { billId: id }), 0);
  });

  it('hides files that never arrived and refuses ones that are too large', async () => {
    const id = await create();
    const pending = await send('owner', 'post', `/costs/bills/${id}/files`, pdf);
    const fileId = pending.body.id as string;
    const early = await send('owner', 'post', `/costs/files/${fileId}/complete`);
    assert.equal(early.status, 400);
    const opened = await send('owner', 'get', `/costs/files/${fileId}/download`);
    assert.equal(opened.status, 404);

    const large = await attach(id, {}, 51 * 1024 * 1024);
    assert.equal(large.completed.status, 400);
    assert.equal(stored.has(large.key), false);
    const declared = { ...pdf, fileSize: 51 * 1024 * 1024 };
    const refused = await send('owner', 'post', `/costs/bills/${id}/files`, declared);
    assert.equal(refused.status, 422);
    assert.deepEqual((await billOf(id)).files, []);
  });

  it('limits the number of files of a bill', async () => {
    const id = await create();
    await Promise.all(Array.from({ length: MAX_FILES_PER_BILL }, () => attach(id)));
    const refused = await send('owner', 'post', `/costs/bills/${id}/files`, pdf);
    assert.equal(refused.status, 400);
  });

  it('keeps the bills of a deleted project, read-only', async () => {
    const id = await create({ projectId: 'project-gone' });
    const file = await attach(id);
    await orm.em
      .fork()
      .nativeUpdate(Project, { id: 'project-gone' }, { deletedAt: new Date() });
    assert.deepEqual((await billOf(id)).project, {
      id: 'project-gone',
      name: 'project-gone',
      deleted: true,
    });
    const attempts = await Promise.all([
      send('owner', 'put', `/costs/bills/${id}`, { ...body, ...line }),
      send('owner', 'delete', `/costs/bills/${id}`),
      send('owner', 'post', `/costs/bills/${id}/files`, pdf),
      send('owner', 'delete', `/costs/files/${file.id}`),
      send('owner', 'get', `/costs/files/${file.id}/download`),
    ]);
    assert.deepEqual(
      attempts.map((response) => response.status),
      [400, 400, 400, 400, 200],
    );
  });

  it('filters by project and limits the period', async () => {
    const id = await create({ projectId: 'project-b' });
    const response = await list(
      'member',
      'workspaceId=ws-acme&from=2026-01&to=2026-02&projectId=project-b',
    );
    assert.deepEqual(response.body.months, ['2026-01', '2026-02']);
    const items = response.body.items as Bill[];
    assert.ok(items.some((bill) => bill.id === id));
    assert.ok(items.every((bill) => bill.project?.id === 'project-b'));

    const invalid = await Promise.all(
      [
        'workspaceId=acme&from=2026-02&to=2026-01',
        'workspaceId=acme&from=2024-01&to=2026-01',
        'workspaceId=acme&from=0000-01&to=9999-12',
        'workspaceId=acme&from=2026-01',
        'from=2026-01&to=2026-02',
      ].map((query) => list('owner', query)),
    );
    assert.deepEqual(
      invalid.map((result) => result.status),
      [400, 400, 400, 422, 422],
    );
    const longest = await list('owner', 'workspaceId=acme&from=2024-02&to=2026-01');
    assert.equal(longest.status, 200);
  });

  it('converts with the workspace rate of the month', async () => {
    const usd = { ...line, amount: 40, currency: 'USD', exchangeRate: null };
    const early = await send('owner', 'post', '/costs/bills', { ...body, bills: [usd] });
    assert.equal(early.status, 400, 'a bill cannot follow rates that do not exist');

    const setRate = (month: string, rate: unknown, scope = 'onward', member = 'owner') =>
      send(member, 'put', `/costs/rates/${month}`, { workspaceId: 'acme', rate, scope });
    const removeRate = (month: string, member = 'owner') =>
      send(member, 'delete', `/costs/rates/${month}?workspaceId=acme`);

    assert.equal((await setRate('2026-02', 25_000)).status, 200);
    assert.equal((await removeRate('2026-02')).status, 400);
    const following = await Promise.all(
      ['2026-01', '2026-04', '2026-06'].map((month) => create({ ...usd, month })),
    );
    const own = await create({ ...usd, month: '2026-06', exchangeRate: 20_000 });
    const amounts = async () =>
      (await Promise.all(following.map(billOf))).map((bill) => bill.vnd);
    assert.deepEqual(await amounts(), Array(3).fill(1_000_000));

    const both = await Promise.all([
      setRate('2026-04', 26_000, 'onward', 'admin'),
      setRate('2026-06', 27_500.5, 'month'),
    ]);
    assert.deepEqual(
      both.map((response) => response.status),
      [200, 200],
    );
    assert.deepEqual(await amounts(), [1_000_000, 1_040_000, 1_100_020]);
    assert.equal((await billOf(following[0])).exchangeRate, null);
    assert.equal((await billOf(own)).vnd, 800_000);

    assert.equal((await removeRate('2026-04')).status, 200);
    assert.deepEqual(await amounts(), [1_000_000, 1_000_000, 1_100_020]);
    assert.equal((await removeRate('2026-04')).status, 404);

    const memberReport = await list('member');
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
});
