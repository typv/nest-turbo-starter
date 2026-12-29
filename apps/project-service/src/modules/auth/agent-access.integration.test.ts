import { EntityManager, MikroORM, RequestContext } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { INestApplication, Inject, Module, Type } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- Nest decorators require reflect metadata.
import 'reflect-metadata';
import request from 'supertest';
import { AGENT_TOKEN_PREFIX, signAgentToken } from './agent-token';
import { ApiKeyOrJwtAuthGuard } from './guards/api-key-or-jwt-auth.guard';
import { JwtStrategy } from './strategies/jwt.strategy';
import {
  Cycle,
  CycleHistory,
  Member,
  Workspace,
  WorkspaceMember,
} from '../../data-access';
import { CyclesController } from '../cycles/cycles.controller';
import { CyclesService } from '../cycles/cycles.service';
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
import { ProjectStatusesController } from '../project-statuses/project-statuses.controller';
import { ProjectStatusesService } from '../project-statuses/project-statuses.service';
import { ProjectsController } from '../projects/projects.controller';
import { ProjectsService } from '../projects/projects.service';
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
  ];
const controllers: [Type, Type][] = [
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
];
// tsx does not emit Nest's design metadata, so name each controller's service here.
for (const [controller, service] of controllers)
  Inject(service)(controller, undefined, 0);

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
    return {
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
