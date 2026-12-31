import { EntityManager, MikroORM, RequestContext } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { INestApplication, Inject, Module, Type } from '@nestjs/common';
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
import { isAgentRoute } from './agent-access';
import { AGENT_TOKEN_PREFIX, signAgentToken } from './agent-token';
import { ApiKeyOrJwtAuthGuard } from './guards/api-key-or-jwt-auth.guard';
import { JwtStrategy } from './strategies/jwt.strategy';
import {
  Cycle,
  CycleHistory,
  Member,
  ProjectMonitor,
  Workspace,
  WorkspaceMember,
} from '../../data-access';
import { CostFilesService } from '../costs/cost-files.service';
import { CostsAccess } from '../costs/costs-access';
import { CostsController } from '../costs/costs.controller';
import { CostsService } from '../costs/costs.service';
import { ExchangeRatesController } from '../costs/exchange-rates.controller';
import { ExchangeRatesService } from '../costs/exchange-rates.service';
import { CyclesController } from '../cycles/cycles.controller';
import { CyclesService } from '../cycles/cycles.service';
import { DocumentsAccess } from '../documents/documents-access';
import { DocumentsController } from '../documents/documents.controller';
import { DocumentsService } from '../documents/documents.service';
import { FoldersController } from '../documents/folders.controller';
import { FoldersService } from '../documents/folders.service';
import { SearchController } from '../documents/search.controller';
import { SearchService } from '../documents/search.service';
import { InitiativesController } from '../initiatives/initiatives.controller';
import { InitiativesService } from '../initiatives/initiatives.service';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import { IssueStatusesController } from '../issue-statuses/issue-statuses.controller';
import { IssueStatusesService } from '../issue-statuses/issue-statuses.service';
import { IssuesController } from '../issues/issues.controller';
import { IssuesService } from '../issues/issues.service';
import { LabelsController } from '../labels/labels.controller';
import { LabelsService } from '../labels/labels.service';
import { MembersController } from '../members/members.controller';
import { MembersService } from '../members/members.service';
import { MonitorAlertsService } from '../monitors/monitor-alerts.service';
import {
  MonitorsController,
  WorkspaceMonitorsController,
} from '../monitors/monitors.controller';
import { MonitorsService } from '../monitors/monitors.service';
import { ProjectStatusesController } from '../project-statuses/project-statuses.controller';
import { ProjectStatusesService } from '../project-statuses/project-statuses.service';
import { ProjectsController } from '../projects/projects.controller';
import { ProjectsService } from '../projects/projects.service';
import { RecurringCompletionsService } from '../recurring-tasks/recurring-completions.service';
import { RecurringTasksAccess } from '../recurring-tasks/recurring-tasks-access';
import { RecurringTasksController } from '../recurring-tasks/recurring-tasks.controller';
import { RecurringTasksService } from '../recurring-tasks/recurring-tasks.service';
import { TargetEntriesService } from '../targets/target-entries.service';
import { TargetsAccess } from '../targets/targets-access';
import { TargetsController } from '../targets/targets.controller';
import { TargetsService } from '../targets/targets.service';
import { TeamsController } from '../teams/teams.controller';
import { TeamsService } from '../teams/teams.service';
import { ViewsController } from '../views/views.controller';
import { ViewsService } from '../views/views.service';
import { WorkspacesController } from '../workspaces/workspaces.controller';
import { WorkspacesService } from '../workspaces/workspaces.service';

const SECRET = 'circle-local-agent-test-secret';
let orm: MikroORM<PostgreSqlDriver>;

const noPresence = { getUsersPresence: async () => ({}) };
const services: [Type, (em: EntityManager, workspaces: WorkspacesService) => unknown][] =
  [
    [WorkspacesService, (_em, workspaces) => workspaces],
    [IssuesService, (em, workspaces) => new IssuesService(em, workspaces)],
    [ProjectsService, (em, workspaces) => new ProjectsService(em, workspaces)],
    [CyclesService, (em, workspaces) => new CyclesService(em, workspaces)],
    [LabelsService, (em, workspaces) => new LabelsService(em, workspaces)],
    [IssueStatusesService, (em, workspaces) => new IssueStatusesService(em, workspaces)],
    [
      ProjectStatusesService,
      (em, workspaces) => new ProjectStatusesService(em, workspaces),
    ],
    [InitiativesService, (em, workspaces) => new InitiativesService(em, workspaces)],
    [ViewsService, (em, workspaces) => new ViewsService(em, workspaces)],
    [
      TeamsService,
      (em, workspaces) =>
        new TeamsService(em, workspaces, new IssueStatusesService(em, workspaces)),
    ],
    [
      MembersService,
      (em, workspaces) =>
        new MembersService(em, {} as never, workspaces, noPresence as never),
    ],
    [
      CostFilesService,
      (em, workspaces) =>
        new CostFilesService(em, new CostsAccess(em, workspaces), {} as never),
    ],
    [
      CostsService,
      (em, workspaces) => {
        const access = new CostsAccess(em, workspaces);
        return new CostsService(
          em,
          access,
          new CostFilesService(em, access, {} as never),
        );
      },
    ],
    [
      ExchangeRatesService,
      (em, workspaces) => new ExchangeRatesService(em, new CostsAccess(em, workspaces)),
    ],
    [
      TargetsService,
      (em, workspaces) => new TargetsService(em, new TargetsAccess(em, workspaces)),
    ],
    [
      TargetEntriesService,
      (em, workspaces) => new TargetEntriesService(em, new TargetsAccess(em, workspaces)),
    ],
    [
      RecurringTasksService,
      (em, workspaces) =>
        new RecurringTasksService(em, new RecurringTasksAccess(em, workspaces)),
    ],
    [
      RecurringCompletionsService,
      (em, workspaces) =>
        new RecurringCompletionsService(em, new RecurringTasksAccess(em, workspaces)),
    ],
    [
      DocumentsService,
      (em, workspaces) => new DocumentsService(em, new DocumentsAccess(em, workspaces)),
    ],
    [
      FoldersService,
      (em, workspaces) => new FoldersService(new DocumentsAccess(em, workspaces)),
    ],
    [
      SearchService,
      (em, workspaces) => new SearchService(em, new DocumentsAccess(em, workspaces)),
    ],
    [MonitorsService, (em, workspaces) => new MonitorsService(em, workspaces)],
    [MonitorAlertsService, (em, workspaces) => new MonitorAlertsService(em, workspaces)],
  ];
const controllers: [Type, ...Type[]][] = [
  [WorkspacesController, WorkspacesService],
  [IssuesController, IssuesService],
  [ProjectsController, ProjectsService],
  [CyclesController, CyclesService],
  [LabelsController, LabelsService],
  [IssueStatusesController, IssueStatusesService],
  [ProjectStatusesController, ProjectStatusesService],
  [InitiativesController, InitiativesService],
  [ViewsController, ViewsService],
  [TeamsController, TeamsService],
  [MembersController, MembersService],
  [CostsController, CostsService, CostFilesService],
  [ExchangeRatesController, ExchangeRatesService],
  [TargetsController, TargetsService, TargetEntriesService],
  [RecurringTasksController, RecurringTasksService, RecurringCompletionsService],
  [FoldersController, FoldersService],
  [SearchController, SearchService],
  [DocumentsController, DocumentsService],
  [WorkspaceMonitorsController, MonitorsService],
  [MonitorsController, MonitorsService, MonitorAlertsService],
];
// tsx does not emit Nest's design metadata, so name each controller's services here.
for (const [controller, ...injected] of controllers)
  injected.forEach((service, index) => Inject(service)(controller, undefined, index));

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({ secret: SECRET }),
  ],
  controllers: controllers.map(([controller]) => controller),
  providers: [
    { provide: EntityManager, useFactory: () => orm.em },
    ...services.map(([provide, create]) => ({
      provide,
      useFactory: (em: EntityManager) => create(em, new WorkspacesService(em)),
      inject: [EntityManager],
    })),
    {
      provide: JwtStrategy,
      useFactory: () =>
        new JwtStrategy({
          get: (key: string) => (key === 'JWT_SECRET' ? SECRET : undefined),
        } as ConfigService),
    },
    {
      provide: APP_GUARD,
      useFactory: (reflector: Reflector, em: EntityManager) =>
        new ApiKeyOrJwtAuthGuard(reflector, em),
      inject: [Reflector, EntityManager],
    },
  ],
})
class AgentAccessTestModule {}

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
interface Seeded {
  team: string;
  project: string;
  issue: string;
  label: string;
  cycle: string;
  initiative: string;
  view: string;
  bill: string;
  target: string;
  entry: string;
  recurring: string;
  period: string;
  document: string;
  projectDocument: string;
  folder: string;
}

describe('Agent access', () => {
  let app: INestApplication;
  let session: string;
  let agent: string;
  const seeded = {} as Record<'one' | 'two', Seeded>;

  const send = (token: string, method: Method, path: string, body?: object) => {
    const client = request(app.getHttpServer());
    const call = client[method](`/circle/api${path}`).set(
      'Authorization',
      `Bearer ${token}`,
    );
    return body ? call.send(body) : call;
  };
  const create = async (path: string, body: object) => {
    const response = await send(session, 'post', path, body);
    assert.equal(response.status, 201, `${path}: ${JSON.stringify(response.body)}`);
    return response.body;
  };

  const entryOf = (reason: string) => ({
    id: randomUUID(),
    amount: 1,
    reason,
    occurredAt: '2026-12-01T00:00:00Z',
  });

  /** Fills a workspace through the API as a normal session; every name holds the workspace id. */
  async function seed(workspaceId: string): Promise<Seeded> {
    const name = `secret-${workspaceId}`;
    const teamId = workspaceId.toUpperCase();
    await create('/teams', { id: teamId, name, icon: 'circle', workspaceId });
    const project = await create('/projects', { name, teamId });
    const cycle = await create('/cycles', {
      name,
      teamId,
      status: 'upcoming',
      startDate: '2027-01-04',
      endDate: '2027-01-17',
    });
    const issue = await create('/issues', { title: name, teamId, projectId: project.id });
    const label = await create('/labels', { name, color: '#ff0000', workspaceId });
    const initiative = await create('/initiatives', { name, workspaceId });
    const view = await create('/views', {
      name,
      workspaceId,
      type: 'issue',
    });
    const costs = { workspaceId, month: '2026-12' };
    const { ids } = await create('/costs/bills', {
      ...costs,
      projectId: project.id,
      bills: [{ name, amount: 1, currency: 'VND' }],
    });
    await create('/costs/bills', {
      ...costs,
      projectId: null,
      bills: [{ name: `${name} shared`, amount: 1, currency: 'VND' }],
    });
    await send(session, 'put', '/costs/rates/2026-12', {
      workspaceId,
      rate: 26_000,
      scope: 'onward',
    });
    const target = await create('/targets', {
      workspaceId,
      label: name,
      unit: 'VND',
      targetValue: 10,
    });
    const entry = await create(`/targets/${target.id}/entries`, entryOf(name));
    const recurring = await create('/recurring-tasks', {
      workspaceId,
      name,
      frequency: 'monthly',
      dueDay: 31,
    });
    const tasks = await send(
      session,
      'get',
      `/recurring-tasks?workspaceId=${workspaceId}`,
    );
    const folder = await create('/documents/folders', { workspaceId, name });
    const document = await create('/documents', { workspaceId, name, content: name });
    const projectDocument = await create('/documents', {
      workspaceId,
      projectId: project.id,
      name,
    });
    const em = orm.em.fork();
    em.persist(
      new ProjectMonitor({
        projectId: project.id,
        name,
        url: 'https://example.com/',
        createdBy: 'tuan',
      }),
    );
    await em.flush();
    return {
      bill: ids[0],
      target: target.id,
      entry: entry.id,
      recurring: recurring.id,
      period: tasks.body.items[0].current.period,
      folder: folder.id,
      document: document.id,
      projectDocument: projectDocument.id,
      team: teamId,
      project: project.id,
      cycle: cycle.id,
      issue: issue.identifier,
      label: label.id,
      initiative: initiative.id,
      view: view.id,
    };
  }

  before(async () => {
    process.env.JWT_SECRET = SECRET;
    orm = await createIntegrationTestOrm();
    // The service reads this from design metadata, which tsx does not emit.
    const cycle = orm.getMetadata().get(Cycle).properties;
    const snapshot = orm.getMetadata().get(CycleHistory).properties;
    for (const date of [cycle.startDate, cycle.endDate, snapshot.recordedOn]) {
      date.runtimeType = 'Date';
    }
    const em = orm.em.fork();
    em.persist([
      new Member({ id: 'tuan', email: 'tuan@example.test', name: 'tuan', role: 'Admin' }),
      new Member({
        id: 'only-two',
        email: 'two@example.test',
        name: 'secret-two member',
      }),
      ...['one', 'two'].flatMap((id) => [
        new Workspace({
          id,
          name: `secret-${id}`,
          slug: id,
          ownerId: 'tuan',
          inviteCode: id,
        }),
        new WorkspaceMember({
          id: `${id}-tuan`,
          workspaceId: id,
          memberId: 'tuan',
          role: 'Owner',
        }),
      ]),
      new WorkspaceMember({
        id: 'two-only',
        workspaceId: 'two',
        memberId: 'only-two',
        role: 'Member',
      }),
    ]);
    await em.flush();

    app = await NestFactory.create(AgentAccessTestModule, { logger: false });
    app.setGlobalPrefix('circle/api');
    app.use((_req: unknown, _res: unknown, next: () => void) =>
      RequestContext.create(orm.em, next),
    );
    await app.listen(0, '127.0.0.1');
    session = app.get(JwtService).sign({ sub: 'tuan', email: 'tuan@example.test' });
    seeded.one = await seed('one');
    seeded.two = await seed('two');
    agent = signAgentToken({ memberId: 'tuan', workspaceId: 'one' });
  });

  after(async () => {
    await app?.close();
    await dropIntegrationTestOrm(orm);
  });

  const LISTS = [
    '/issues',
    '/issues/facets',
    '/issues/archived',
    '/projects',
    '/teams',
    '/labels',
    '/initiatives',
    '/views',
    '/members',
    '/members/tuan/teams',
  ];

  it('lists its own workspace and nothing of the other one', async () => {
    await Promise.all(
      LISTS.map(async (path) => {
        const response = await send(agent, 'get', path);
        assert.equal(response.status, 200, `${path}: ${JSON.stringify(response.body)}`);
        const text = JSON.stringify(response.body);
        assert.doesNotMatch(text, /secret-two|TWO/, path);
      }),
    );
    await Promise.all(
      ['/issues', '/projects', '/teams', '/labels', '/initiatives', '/views'].map(
        async (path) => {
          const { body } = await send(agent, 'get', path);
          assert.match(JSON.stringify(body), /secret-one/, path);
        },
      ),
    );
  });

  it('gets nothing by asking for the other workspace', async () => {
    const paths = LISTS.map((path) => `${path}?workspaceId=two`).concat(
      ['/issues', '/projects', '/labels', '/cycles'].map((path) => `${path}?teamId=TWO`),
      '/cycles',
      `/issues?projectId=${seeded.two.project}`,
      `/issues?cycleId=${seeded.two.cycle}`,
    );
    await Promise.all(
      paths.map(async (path) => {
        const response = await send(agent, 'get', path);
        assert.doesNotMatch(JSON.stringify(response.body), /secret-two/, path);
      }),
    );
  });

  const singles = (ids: Seeded) => [
    `/issues/${ids.issue}`,
    `/issues/${ids.issue}/detail`,
    `/issues/${ids.issue}/subscription`,
    `/projects/${ids.project}`,
    `/projects/${ids.project}/detail`,
    `/projects/${ids.project}/members`,
    `/projects/${ids.project}/subscription`,
    `/teams/${ids.team}`,
    `/teams/${ids.team}/members`,
    `/teams/${ids.team}/issue-statuses`,
    `/workspaces/${ids.team.toLowerCase()}/project-statuses`,
    `/cycles/${ids.cycle}`,
    `/cycles/${ids.cycle}/history`,
    `/labels/${ids.label}`,
    `/initiatives/${ids.initiative}`,
    `/views/${ids.view}`,
  ];

  it('opens items of its own workspace only', async () => {
    await Promise.all(
      singles(seeded.one).map(async (path) => {
        assert.equal((await send(agent, 'get', path)).status, 200, path);
      }),
    );
    await Promise.all(
      [...singles(seeded.two), '/members/only-two'].map(async (path) => {
        const response = await send(agent, 'get', path);
        assert.ok([403, 404].includes(response.status), `${path}: ${response.status}`);
      }),
    );
  });

  it('cannot change anything of the other workspace', async () => {
    const { two, one } = seeded;
    const writes: [Method, string, object?][] = [
      ['patch', `/issues/${two.issue}`, { title: 'changed' }],
      ['post', `/issues/${two.issue}/comments`, { body: 'changed' }],
      [
        'post',
        `/issues/${two.issue}/relations`,
        { type: 'blocks', targetIdentifier: one.issue },
      ],
      ['post', `/issues/${two.issue}/subscription`],
      ['delete', `/issues/${two.issue}`],
      ['post', '/issues', { title: 'changed', teamId: two.team }],
      ['patch', `/issues/${one.issue}`, { teamId: two.team }],
      ['patch', `/issues/${one.issue}`, { projectId: two.project }],
      ['patch', `/issues/${one.issue}`, { cycleId: two.cycle }],
      ['patch', `/issues/${one.issue}`, { labelIds: [two.label] }],
      ['patch', `/projects/${two.project}`, { name: 'changed' }],
      ['put', `/projects/${two.project}/members`, { memberIds: ['tuan'] }],
      ['post', `/projects/${two.project}/milestones`, { name: 'changed' }],
      ['delete', `/projects/${two.project}`],
      ['post', '/projects', { name: 'changed', teamId: two.team }],
      ['patch', `/teams/${two.team}`, { name: 'changed' }],
      ['post', `/teams/${two.team}/members`, { memberId: 'only-two' }],
      ['post', `/teams/${two.team}/join`],
      ['delete', `/teams/${two.team}`],
      ['post', '/teams', { id: 'NEW', name: 'changed', icon: 'x', workspaceId: 'two' }],
      ['patch', `/cycles/${two.cycle}`, { name: 'changed' }],
      ['delete', `/cycles/${two.cycle}`],
      ['patch', `/labels/${two.label}`, { name: 'changed' }],
      ['delete', `/labels/${two.label}`],
      ['post', '/labels', { name: 'changed', color: '#fff', workspaceId: 'two' }],
      ['patch', `/initiatives/${two.initiative}`, { name: 'changed' }],
      ['delete', `/initiatives/${two.initiative}`],
      ['post', '/initiatives', { name: 'changed', workspaceId: 'two' }],
      ['patch', `/views/${two.view}`, { name: 'changed' }],
      ['delete', `/views/${two.view}`],
      ['post', '/views', { name: 'changed', workspaceId: 'two', type: 'issue' }],
    ];
    await Promise.all(
      writes.map(async ([method, path, body]) => {
        const { status } = await send(agent, method, path, body);
        // Deleting what cannot be found counts as done in this API; the check below settles it.
        const refused = (status >= 400 && status < 500) || method === 'delete';
        assert.ok(refused, `${method} ${path}: ${status}`);
      }),
    );
    // The session still sees the other workspace as it was.
    await Promise.all(
      singles(two).map(async (path) => {
        const response = await send(session, 'get', path);
        assert.equal(response.status, 200, path);
        assert.doesNotMatch(JSON.stringify(response.body), /changed"/, path);
      }),
    );
  });

  it('writes in its own workspace as the member', async () => {
    const created = await send(agent, 'post', '/issues', {
      title: 'By agent',
      teamId: 'ONE',
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const path = `/issues/${created.body.identifier}`;
    assert.equal((await send(agent, 'patch', path, { title: 'Edited' })).status, 200);
    assert.equal((await send(session, 'get', path)).body.title, 'Edited');
  });

  /** Costs, targets, recurring tasks, documents and servers; each answer holds the name of the workspace. */
  const workspaceData = (workspaceId: 'one' | 'two') => {
    const ids = seeded[workspaceId];
    return [
      `/costs/bills?workspaceId=${workspaceId}&from=2026-12&to=2026-12`,
      `/targets?workspaceId=${workspaceId}`,
      `/targets/${ids.target}/entries`,
      `/recurring-tasks?workspaceId=${workspaceId}`,
      `/documents/browse?workspaceId=${workspaceId}`,
      `/documents/browse?projectId=${ids.project}`,
      `/documents/search?workspaceId=${workspaceId}&q=secret`,
      `/documents/${ids.document}`,
      `/documents/${ids.projectDocument}`,
      `/monitors?workspaceId=${workspaceId}`,
      `/projects/${ids.project}/monitors`,
    ];
  };

  it('reads costs, targets, documents and servers of its own workspace only', async () => {
    await Promise.all(
      workspaceData('one').map(async (path) => {
        const response = await send(agent, 'get', path);
        assert.equal(response.status, 200, `${path}: ${JSON.stringify(response.body)}`);
        assert.match(JSON.stringify(response.body), /secret-one/, path);
      }),
    );
    await Promise.all(
      [...workspaceData('two'), '/documents/projects?workspaceId=two'].map(
        async (path) => {
          const response = await send(agent, 'get', path);
          assert.ok([403, 404].includes(response.status), `${path}: ${response.status}`);
        },
      ),
    );
    const bills = '/costs/bills?workspaceId=one&from=2026-12&to=2026-12';
    const mixed = await send(agent, 'get', `${bills}&projectId=${seeded.two.project}`);
    assert.doesNotMatch(JSON.stringify(mixed.body), /secret-two/);
  });

  it('cannot change costs, targets or documents of the other workspace', async () => {
    const { one, two } = seeded;
    const bill = { name: 'changed', amount: 2, currency: 'VND', month: '2026-12' };
    const bills = { month: '2026-12', bills: [bill] };
    const target = { label: 'changed', unit: 'VND', targetValue: 1 };
    const writes: [Method, string, object?][] = [
      ['post', '/costs/bills', { ...bills, workspaceId: 'two', projectId: null }],
      ['post', '/costs/bills', { ...bills, workspaceId: 'one', projectId: two.project }],
      ['put', `/costs/bills/${two.bill}`, { ...bill, projectId: two.project }],
      ['put', `/costs/bills/${one.bill}`, { ...bill, projectId: two.project }],
      ['delete', `/costs/bills/${two.bill}`],
      ['put', '/costs/rates/2027-01', { workspaceId: 'two', rate: 1, scope: 'onward' }],
      ['delete', '/costs/rates/2026-12?workspaceId=two'],
      ['post', '/targets', { ...target, workspaceId: 'two' }],
      ['patch', `/targets/${two.target}`, { label: 'changed' }],
      ['post', `/targets/${two.target}/entries`, entryOf('changed')],
      ['delete', `/targets/${two.target}/entries/${two.entry}`],
      ['post', '/documents', { workspaceId: 'two', name: 'changed' }],
      [
        'post',
        '/documents',
        { workspaceId: 'one', projectId: two.project, name: 'changed' },
      ],
      ['patch', `/documents/${two.document}`, { name: 'changed' }],
      ['patch', `/documents/${two.projectDocument}`, { name: 'changed' }],
      ['patch', `/documents/${one.document}`, { folderId: two.folder }],
      ['post', '/documents/folders', { workspaceId: 'two', name: 'changed' }],
      ['patch', `/documents/folders/${two.folder}`, { name: 'changed' }],
    ];
    const initial = await Promise.all(
      workspaceData('two').map((path) => send(session, 'get', path)),
    );
    await Promise.all(
      writes.map(async ([method, path, body]) => {
        const { status } = await send(agent, method, path, body);
        assert.ok([403, 404].includes(status), `${method} ${path}: ${status}`);
      }),
    );
    const final = await Promise.all(
      workspaceData('two').map((path) => send(session, 'get', path)),
    );
    assert.deepEqual(
      final.map(({ body }) => body),
      initial.map(({ body }) => body),
    );
  });

  it('writes costs, targets and documents in its own workspace', async () => {
    const { target, project } = seeded.one;
    const writes: [Method, string, object, number][] = [
      [
        'post',
        '/costs/bills',
        {
          workspaceId: 'one',
          projectId: project,
          month: '2026-11',
          bills: [{ name: 'VPS', amount: 5, currency: 'USD', exchangeRate: null }],
        },
        201,
      ],
      [
        'put',
        '/costs/rates/2027-02',
        { workspaceId: 'one', rate: 27_000, scope: 'onward' },
        200,
      ],
      ['post', `/targets/${target}/entries`, entryOf('By agent'), 201],
      ['patch', `/targets/${target}`, { targetValue: 20 }, 200],
      ['post', '/documents', { workspaceId: 'one', name: 'By agent' }, 201],
      ['post', '/documents/folders', { workspaceId: 'one', name: 'By agent' }, 201],
    ];
    await Promise.all(
      writes.map(async ([method, path, body, expected]) => {
        const response = await send(agent, method, path, body);
        assert.equal(
          response.status,
          expected,
          `${method} ${path}: ${JSON.stringify(response.body)}`,
        );
      }),
    );
  });

  it('reads and completes recurring tasks of its own workspace only', async () => {
    const { one, two } = seeded;
    const history = await send(agent, 'get', `/recurring-tasks/${one.recurring}/history`);
    assert.equal(history.status, 200, JSON.stringify(history.body));
    const calls: [Method, (ids: Seeded) => string, object?][] = [
      ['put', (ids) => `/recurring-tasks/${ids.recurring}/periods/${ids.period}`],
      ['delete', (ids) => `/recurring-tasks/${ids.recurring}/periods/${ids.period}`],
      ['patch', (ids) => `/recurring-tasks/${ids.recurring}`, { dueDay: 20 }],
    ];
    await Promise.all(
      calls.map(async ([method, pathOf, body]) => {
        const own = await send(agent, method, pathOf(one), body);
        assert.equal(own.status, 200, `${method}: ${JSON.stringify(own.body)}`);
        const other = await send(agent, method, pathOf(two), body);
        assert.equal(other.status, 404, `${method}: ${JSON.stringify(other.body)}`);
      }),
    );
    const createIn = (workspaceId: string) =>
      send(agent, 'post', '/recurring-tasks', {
        workspaceId,
        name: 'By agent',
        frequency: 'daily',
      });
    assert.equal((await createIn('one')).status, 201);
    assert.equal((await createIn('two')).status, 404);
    const other = `/recurring-tasks/${two.recurring}/history`;
    assert.equal((await send(agent, 'get', other)).status, 404);
  });

  it('has no route to files, trash, deleted documents or reminders', () => {
    const refused: [string, string][] = [
      ['POST', '/costs/bills/b1/files'],
      ['GET', '/costs/files/f1/download'],
      ['DELETE', '/costs/files/f1'],
      ['GET', '/targets/notifications'],
      ['PUT', '/targets/notifications/timezone'],
      ['PUT', '/targets/target-id/notifications'],
      ['PUT', '/recurring-tasks/task-id/notifications'],
      ['DELETE', '/recurring-tasks/task-id'],
      ['POST', '/documents/files/presign'],
      ['GET', '/documents/d1/download'],
      ['GET', '/documents/trash'],
      ['GET', '/documents/TRASH'],
      ['DELETE', '/documents/d1'],
      ['DELETE', '/documents/folders/f1'],
      ['DELETE', '/documents/d1/permanent'],
      ['POST', '/documents/d1/restore'],
      ['POST', '/documents/architecture'],
      ['GET', '/documents/d1/drawings/x1'],
      ['POST', '/documents/d1/drawings'],
      ['PATCH', '/documents/d1/drawings/x1'],
      ['POST', '/monitors'],
    ];
    for (const [method, path] of refused) {
      assert.equal(isAgentRoute(method, `/circle/api${path}`), false, path);
    }
  });

  it('stays out of accounts, workspaces and invitations', async () => {
    const refused: [Method, string][] = [
      ['get', '/workspaces/one'],
      ['post', '/workspaces'],
      ['post', '/workspaces/one/invite-code'],
      ['post', '/workspaces/one/project-statuses'],
      ['get', '/api-keys'],
      ['post', '/members'],
      ['patch', '/members/tuan'],
      ['get', '/issues-export'],
    ];
    await Promise.all(
      refused.map(async ([method, path]) => {
        const { status } = await send(agent, method, path);
        assert.ok([403, 404].includes(status), `${method} ${path}: ${status}`);
      }),
    );
    // mcp-server reads this list to check the token.
    const { body } = await send(agent, 'get', '/workspaces');
    assert.deepEqual(
      body.map((workspace: { id: string }) => workspace.id),
      ['one'],
    );
  });

  it('refuses altered tokens and is no session without its prefix', async () => {
    const bare = agent.slice(AGENT_TOKEN_PREFIX.length);
    const [header, , signature] = bare.split('.');
    const claims = Buffer.from(
      JSON.stringify({ sub: 'tuan', workspaceId: 'two', exp: 9_999_999_999 }),
    ).toString('base64url');
    const tokens = [
      bare,
      `${AGENT_TOKEN_PREFIX}${session}`,
      `${AGENT_TOKEN_PREFIX}${header}.${claims}.${signature}`,
      AGENT_TOKEN_PREFIX,
    ];
    await Promise.all(
      tokens.map(async (token) => {
        assert.equal(
          (await send(token, 'get', '/issues')).status,
          401,
          token.slice(0, 20),
        );
      }),
    );
  });

  it('leaves normal sessions unlimited, also at the same moment', async () => {
    const [limited, full] = await Promise.all([
      send(agent, 'get', '/teams'),
      send(session, 'get', '/teams'),
    ]);
    assert.doesNotMatch(JSON.stringify(limited.body), /secret-two/);
    assert.match(JSON.stringify(full.body), /secret-two/);
  });
});
