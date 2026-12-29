import { EntityManager, MikroORM, RequestContext } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { INestApplication, Inject, Module, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
// tsx does not emit Nest's design:paramtypes metadata; bind the controller token explicitly.
// oxlint-disable-next-line import/no-unassigned-import -- Nest decorators require reflect metadata.
import 'reflect-metadata';
import request from 'supertest';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import {
  Issue,
  IssueActivity,
  Member,
  Project,
  ProjectDependency,
  ProjectMember,
  ProjectMilestone,
  Team,
  Workspace,
  WorkspaceMember,
} from '../../data-access';
import { ALL_ENTITIES } from '../../data-access/all.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { TeamsController } from '../teams/teams.controller';
import { TeamsService } from '../teams/teams.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

const TEST_JWT_SECRET = 'circle-local-project-dependency-test-secret';
let testOrm: MikroORM<PostgreSqlDriver> | undefined;
let testSchema: string | undefined;

Inject(ProjectsService)(ProjectsController, undefined, 0);
Inject(TeamsService)(TeamsController, undefined, 0);

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({ secret: TEST_JWT_SECRET }),
  ],
  controllers: [ProjectsController, TeamsController],
  providers: [
    {
      provide: EntityManager,
      useFactory: () => {
        if (!testOrm)
          throw new Error('Local project dependency database is not initialized');
        return testOrm.em;
      },
    },
    {
      provide: WorkspacesService,
      useFactory: (em: EntityManager) => new WorkspacesService(em),
      inject: [EntityManager],
    },
    {
      provide: ProjectsService,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new ProjectsService(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    {
      provide: TeamsService,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new TeamsService(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    {
      provide: JwtStrategy,
      useFactory: () =>
        new JwtStrategy({
          get: (key: string) => (key === 'JWT_SECRET' ? TEST_JWT_SECRET : undefined),
        } as ConfigService),
    },
    {
      provide: APP_GUARD,
      useFactory: (reflector: Reflector) => new JwtAuthGuard(reflector),
      inject: [Reflector],
    },
  ],
})
class ProjectDependencyPersistenceTestModule {}

describe('Project dependency API persistence and authorization', () => {
  let app: INestApplication | undefined;
  let ownerToken: string;
  let outsiderToken: string;

  before(async () => {
    const databaseUrl = process.env.PROJECT_DEPENDENCY_TEST_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error(
        'PROJECT_DEPENDENCY_TEST_DATABASE_URL must point to the local test database',
      );
    }

    const connection = new URL(databaseUrl);
    const databaseName = connection.pathname.slice(1);
    const localHosts = new Set(['127.0.0.1', 'localhost', '::1']);
    if (connection.protocol !== 'postgres:' && connection.protocol !== 'postgresql:') {
      throw new Error('Project dependency persistence tests require local PostgreSQL');
    }
    if (
      !localHosts.has(connection.hostname) ||
      databaseName !== 'circle_test' ||
      decodeURIComponent(connection.username) !== 'circle_test'
    ) {
      throw new Error(
        'Project dependency persistence tests only connect to local circle_test as circle_test',
      );
    }

    testSchema = `project_dependency_test_${randomUUID().replaceAll('-', '')}`;
    testOrm = await MikroORM.init<PostgreSqlDriver>({
      driver: PostgreSqlDriver,
      host: connection.hostname,
      port: Number(connection.port || 5432),
      dbName: databaseName,
      user: decodeURIComponent(connection.username),
      password: decodeURIComponent(connection.password),
      entities: ALL_ENTITIES,
      schema: testSchema,
      allowGlobalContext: true,
      debug: false,
    });
    await testOrm.schema.create();

    const em = testOrm.em.fork();
    const now = new Date();
    em.persist([
      new Member({
        id: 'project-owner',
        email: 'project-owner@example.test',
        name: 'Project Owner',
        role: 'Member',
      }),
      new Member({
        id: 'project-outsider',
        email: 'project-outsider@example.test',
        name: 'Project Outsider',
        role: 'Member',
      }),
      new Workspace({
        id: 'workspace-one',
        name: 'Workspace One',
        slug: 'workspace-one',
        ownerId: 'project-owner',
        inviteCode: 'workspace-one-invite',
      }),
      new Workspace({
        id: 'workspace-two',
        name: 'Workspace Two',
        slug: 'workspace-two',
        ownerId: 'project-owner',
        inviteCode: 'workspace-two-invite',
      }),
      new WorkspaceMember({
        id: 'workspace-one-owner',
        workspaceId: 'workspace-one',
        memberId: 'project-owner',
        role: 'Owner',
      }),
      new WorkspaceMember({
        id: 'workspace-two-owner',
        workspaceId: 'workspace-two',
        memberId: 'project-owner',
        role: 'Owner',
      }),
      new Team({
        id: 'team-one-a',
        name: 'Team One A',
        icon: 'circle',
        workspaceId: 'workspace-one',
      }),
      new Team({
        id: 'team-one-b',
        name: 'Team One B',
        icon: 'circle',
        workspaceId: 'workspace-one',
      }),
      new Team({
        id: 'team-two',
        name: 'Team Two',
        icon: 'circle',
        workspaceId: 'workspace-two',
      }),
      ...[
        ['project-a', 'Project A', 'team-one-a'],
        ['project-b', 'Project B', 'team-one-b'],
        ['project-c', 'Project C', 'team-two'],
      ].map(
        ([id, name, teamId]) =>
          new Project({
            id,
            name,
            teamId,
            statusId: 'in-progress',
            statusCategory: 'started',
            priorityId: 'no-priority',
            healthId: 'no-update',
            percentComplete: 0,
            icon: 'Cuboid',
            description: [],
            resources: [],
            createdAt: now,
            updatedAt: now,
          }),
      ),
    ]);
    await em.flush();

    app = await NestFactory.create(ProjectDependencyPersistenceTestModule, {
      abortOnError: false,
      logger: ['error'],
    });
    app.setGlobalPrefix('circle/api');
    app.use((_request, _response, next) => {
      if (!testOrm) throw new Error('Local project dependency database was closed');
      RequestContext.create(testOrm.em, next);
    });
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    // A listening server lets the tests send concurrent requests.
    await app.listen(0, '127.0.0.1');

    const jwtService = app.get(JwtService);
    ownerToken = await jwtService.signAsync({
      sub: 'project-owner',
      email: 'project-owner@example.test',
      name: 'Project Owner',
      role: 'Member',
    });
    outsiderToken = await jwtService.signAsync({
      sub: 'project-outsider',
      email: 'project-outsider@example.test',
      name: 'Project Outsider',
      role: 'Member',
    });
  });

  after(async () => {
    await app?.close();
    if (testOrm) {
      try {
        await testOrm.schema.drop();
        if (testSchema) await testOrm.schema.dropNamespace(testSchema);
      } finally {
        await testOrm.close(true);
      }
    }
    testOrm = undefined;
    testSchema = undefined;
  });

  it('persists, scopes, deduplicates, and deletes directed dependencies through the authenticated API', async () => {
    if (!testOrm || !app)
      throw new Error('Local project dependency setup did not complete');

    const create = await request(app.getHttpServer())
      .post('/circle/api/projects/project-b/dependencies')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ relation: 'blocked-by', projectId: 'project-a' });
    assert.equal(create.status, 201, JSON.stringify(create.body));
    assert.deepEqual(create.body.blockedByIds, ['project-a']);

    const em = testOrm.em.fork();
    const stored = await em.findOne(ProjectDependency, {
      blockingProjectId: 'project-a',
      blockedProjectId: 'project-b',
    });
    assert.ok(stored);

    const duplicate = await request(app.getHttpServer())
      .post('/circle/api/projects/project-a/dependencies')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ relation: 'blocking', projectId: 'project-b' });
    assert.equal(duplicate.status, 201, JSON.stringify(duplicate.body));
    assert.equal(
      await em.count(ProjectDependency, {
        blockingProjectId: 'project-a',
        blockedProjectId: 'project-b',
      }),
      1,
    );

    const unauthorized = await request(app.getHttpServer())
      .post('/circle/api/projects/project-a/dependencies')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ relation: 'blocking', projectId: 'project-c' });
    assert.equal(unauthorized.status, 404);
    assert.equal(await em.count(ProjectDependency), 1);

    const crossWorkspace = await request(app.getHttpServer())
      .post('/circle/api/projects/project-b/dependencies')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ relation: 'blocking', projectId: 'project-c' });
    assert.equal(crossWorkspace.status, 400);
    assert.equal(await em.count(ProjectDependency), 1);

    const unauthenticated = await request(app.getHttpServer()).delete(
      '/circle/api/projects/project-b/dependencies/blocked-by/project-a',
    );
    assert.equal(unauthenticated.status, 401);
    assert.ok(
      await em.findOne(ProjectDependency, {
        blockingProjectId: 'project-a',
        blockedProjectId: 'project-b',
      }),
    );

    const deleted = await request(app.getHttpServer())
      .delete('/circle/api/projects/project-b/dependencies/blocked-by/project-a')
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
    assert.equal(
      await em.findOne(ProjectDependency, {
        blockingProjectId: 'project-a',
        blockedProjectId: 'project-b',
      }),
      null,
    );
  });

  it('creates, edits, reorders, and deletes project milestones with scoped issue updates', async () => {
    if (!testOrm || !app)
      throw new Error('Local project milestone setup did not complete');

    const createAlpha = await request(app.getHttpServer())
      .post('/circle/api/projects/project-a/milestones')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Alpha',
        description: 'Initial milestone description',
        targetDate: '2026-11-01',
      });
    assert.equal(createAlpha.status, 201, JSON.stringify(createAlpha.body));
    const alpha = createAlpha.body.milestones[0] as {
      id: string;
      name: string;
      description: string;
      targetDate: string;
    };
    assert.equal(alpha.name, 'Alpha');
    assert.equal(alpha.description, 'Initial milestone description');
    assert.equal(alpha.targetDate, '2026-11-01');

    const createBeta = await request(app.getHttpServer())
      .post('/circle/api/projects/project-a/milestones')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Beta' });
    assert.equal(createBeta.status, 201, JSON.stringify(createBeta.body));
    const betaId = (createBeta.body.milestones as Array<{ id: string }>)[1].id;

    const initialProjectList = await request(app.getHttpServer())
      .get('/circle/api/projects?workspaceId=workspace-one')
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(initialProjectList.status, 200, JSON.stringify(initialProjectList.body));
    const initialProject = (
      initialProjectList.body as Array<{
        id: string;
        milestones: Array<{
          id: string;
          name: string;
          targetDate?: string;
          completedAt?: string;
          completed: boolean;
        }>;
      }>
    ).find((project) => project.id === 'project-a');
    assert.deepEqual(initialProject?.milestones, [
      {
        id: alpha.id,
        name: 'Alpha',
        description: 'Initial milestone description',
        targetDate: '2026-11-01',
        completed: false,
        progress: 0,
        isFocused: true,
      },
      {
        id: betaId,
        name: 'Beta',
        description: null,
        completed: false,
        progress: 0,
        isFocused: false,
      },
    ]);

    const invalidDate = await request(app.getHttpServer())
      .post('/circle/api/projects/project-a/milestones')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Invalid date', targetDate: 'not-a-date' });
    assert.equal(invalidDate.status, 400);

    const em = testOrm.em.fork();
    em.persist([
      new Issue({
        id: 'milestone-linked-issue',
        identifier: 'MILESTONE-1',
        title: 'Unstarted issue linked to a project milestone',
        statusCategory: 'unstarted',
        creatorId: 'project-owner',
        teamId: 'team-one-a',
        projectId: 'project-a',
        milestone: 'Alpha',
      }),
      new Issue({
        id: 'milestone-started-issue',
        identifier: 'MILESTONE-2',
        title: 'Started issue linked to a project milestone',
        statusCategory: 'started',
        creatorId: 'project-owner',
        teamId: 'team-one-a',
        projectId: 'project-a',
        milestone: 'Alpha',
      }),
      new Issue({
        id: 'milestone-completed-issue',
        identifier: 'MILESTONE-3',
        title: 'Completed issue linked to a project milestone',
        statusCategory: 'completed',
        creatorId: 'project-owner',
        teamId: 'team-one-a',
        projectId: 'project-a',
        milestone: 'Alpha',
      }),
      new Issue({
        id: 'milestone-canceled-issue',
        identifier: 'MILESTONE-4',
        title: 'Canceled issue linked to a project milestone',
        statusCategory: 'canceled',
        creatorId: 'project-owner',
        teamId: 'team-one-a',
        projectId: 'project-a',
        milestone: 'Alpha',
      }),
    ]);
    await em.flush();

    const updated = await request(app.getHttpServer())
      .patch(`/circle/api/projects/project-a/milestones/${alpha.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Alpha release',
        description: 'Updated milestone description',
        targetDate: null,
      });
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    assert.deepEqual(
      (
        updated.body.milestones as Array<{
          id: string;
          name: string;
          description: string | null;
        }>
      ).map(({ id, name, description }) => ({ id, name, description })),
      [
        {
          id: alpha.id,
          name: 'Alpha release',
          description: 'Updated milestone description',
        },
        { id: betaId, name: 'Beta', description: null },
      ],
    );
    em.clear();
    const renamedIssue = await em.findOne(Issue, { id: 'milestone-linked-issue' });
    assert.equal(renamedIssue?.milestone, 'Alpha release');
    assert.ok(
      await em.findOne(IssueActivity, {
        issueIdentifier: 'MILESTONE-1',
        text: 'changed milestone from Alpha to Alpha release',
      }),
    );

    const progressDetail = await request(app.getHttpServer())
      .get('/circle/api/projects/project-a/detail')
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(progressDetail.status, 200, JSON.stringify(progressDetail.body));
    assert.deepEqual(
      (
        progressDetail.body.milestones as Array<{
          id: string;
          name: string;
          progress: number;
          isFocused: boolean;
        }>
      ).map(({ id, progress, isFocused }) => ({ id, progress, isFocused })),
      [
        { id: alpha.id, progress: 50, isFocused: true },
        { id: betaId, progress: 0, isFocused: false },
      ],
    );

    const completed = await request(app.getHttpServer())
      .patch(`/circle/api/projects/project-a/milestones/${alpha.id}/toggle`)
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(completed.status, 200, JSON.stringify(completed.body));
    const completedAlpha = (
      completed.body.milestones as Array<{
        id: string;
        completed: boolean;
        completedAt?: string;
      }>
    ).find((milestone) => milestone.id === alpha.id);
    assert.equal(completedAlpha?.completed, true);
    assert.match(completedAlpha?.completedAt ?? '', /^\d{4}-\d{2}-\d{2}$/u);

    const completedProjectList = await request(app.getHttpServer())
      .get('/circle/api/projects?workspaceId=workspace-one')
      .set('Authorization', `Bearer ${ownerToken}`);
    const listedCompletedAlpha = (
      (
        completedProjectList.body as Array<{
          id: string;
          milestones: Array<{ id: string; completed: boolean; completedAt?: string }>;
        }>
      ).find((project) => project.id === 'project-a')?.milestones ?? []
    ).find((milestone) => milestone.id === alpha.id);
    assert.equal(listedCompletedAlpha?.completed, true);
    assert.equal(listedCompletedAlpha?.completedAt, completedAlpha?.completedAt);

    const reopened = await request(app.getHttpServer())
      .patch(`/circle/api/projects/project-a/milestones/${alpha.id}/toggle`)
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(reopened.status, 200, JSON.stringify(reopened.body));
    const reopenedAlpha = (
      reopened.body.milestones as Array<{
        id: string;
        completed: boolean;
        completedAt?: string;
      }>
    ).find((milestone) => milestone.id === alpha.id);
    assert.equal(reopenedAlpha?.completed, false);
    assert.equal(reopenedAlpha?.completedAt, undefined);
    em.clear();
    assert.equal(
      (await em.findOne(ProjectMilestone, { id: alpha.id, projectId: 'project-a' }))
        ?.completedAt,
      null,
    );

    const reordered = await request(app.getHttpServer())
      .put('/circle/api/projects/project-a/milestones/order')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ milestoneIds: [betaId, alpha.id] });
    assert.equal(reordered.status, 200, JSON.stringify(reordered.body));
    assert.deepEqual(
      (reordered.body.milestones as Array<{ id: string }>).map(({ id }) => id),
      [betaId, alpha.id],
    );
    assert.deepEqual(
      (
        reordered.body.milestones as Array<{
          id: string;
          progress: number;
          isFocused: boolean;
        }>
      ).map(({ id, progress, isFocused }) => ({ id, progress, isFocused })),
      [
        { id: betaId, progress: 0, isFocused: true },
        { id: alpha.id, progress: 50, isFocused: false },
      ],
    );

    const outsiderUpdate = await request(app.getHttpServer())
      .patch(`/circle/api/projects/project-a/milestones/${alpha.id}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ name: 'Unauthorized change' });
    assert.equal(outsiderUpdate.status, 404);
    assert.equal(
      (await em.findOne(ProjectMilestone, { id: alpha.id, projectId: 'project-a' }))
        ?.name,
      'Alpha release',
    );

    const invalidReorder = await request(app.getHttpServer())
      .put('/circle/api/projects/project-a/milestones/order')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ milestoneIds: [betaId] });
    assert.equal(invalidReorder.status, 400);
    assert.deepEqual(
      (
        await em.find(
          ProjectMilestone,
          { projectId: 'project-a' },
          { orderBy: { orderIndex: 'ASC' } },
        )
      ).map((milestone) => milestone.id),
      [betaId, alpha.id],
    );

    const unauthenticatedDelete = await request(app.getHttpServer()).delete(
      `/circle/api/projects/project-a/milestones/${alpha.id}`,
    );
    assert.equal(unauthenticatedDelete.status, 401);

    const deleted = await request(app.getHttpServer())
      .delete(`/circle/api/projects/project-a/milestones/${alpha.id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
    assert.deepEqual(
      (deleted.body.milestones as Array<{ id: string }>).map(({ id }) => id),
      [betaId],
    );
    em.clear();
    assert.equal(
      await em.findOne(ProjectMilestone, { id: alpha.id, projectId: 'project-a' }),
      null,
    );
    assert.equal(
      (await em.findOne(Issue, { id: 'milestone-linked-issue' }))?.milestone,
      null,
    );
    assert.ok(
      await em.findOne(IssueActivity, {
        issueIdentifier: 'MILESTONE-1',
        text: 'removed milestone Alpha release',
      }),
    );
  });
  it('exposes project created, updated, and completed timestamps', async () => {
    if (!testOrm || !app)
      throw new Error('Local project timestamp setup did not complete');
    const server = app.getHttpServer();
    const auth = `Bearer ${ownerToken}`;
    const readProject = async () => {
      const response = await request(server)
        .get('/circle/api/projects/project-a')
        .set('Authorization', auth);
      assert.equal(response.status, 200, JSON.stringify(response.body));
      return response.body as {
        createdAt?: string;
        updatedAt?: string;
        completedAt?: string | null;
      };
    };

    const initial = await readProject();
    assert.ok(initial.createdAt && !Number.isNaN(Date.parse(initial.createdAt)));
    assert.ok(initial.updatedAt && !Number.isNaN(Date.parse(initial.updatedAt)));
    assert.equal(initial.completedAt ?? null, null);

    const done = await request(server)
      .patch('/circle/api/projects/project-a')
      .set('Authorization', auth)
      .send({ statusId: 'done' });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    const completed = await readProject();
    assert.ok(completed.completedAt, 'entering a completed status stamps completedAt');

    const reopened = await request(server)
      .patch('/circle/api/projects/project-a')
      .set('Authorization', auth)
      .send({ statusId: 'in-progress' });
    assert.equal(reopened.status, 200, JSON.stringify(reopened.body));
    assert.equal((await readProject()).completedAt ?? null, null);
  });

  describe('who can change the members and lead of a project', () => {
    const url = '/circle/api/projects/people-project';
    const tokenFor = (id: string) =>
      app!.get(JwtService).sign({ sub: id, email: `${id}@example.test` });
    const send = (
      method: 'get' | 'post' | 'put' | 'patch' | 'delete',
      path: string,
      id: string,
    ) => {
      const agent = request(app!.getHttpServer());
      return agent[method](path).set('Authorization', `Bearer ${tokenFor(id)}`);
    };
    const state = async () => {
      const em = testOrm!.em.fork();
      const project = await em.findOneOrFail(Project, { id: 'people-project' });
      const links = await em.find(ProjectMember, { projectId: 'people-project' });
      return {
        leadId: project.leadId,
        teamId: project.teamId,
        members: links.map((link) => link.memberId).sort(),
      };
    };
    const initial = {
      leadId: 'people-lead',
      teamId: 'team-one-a',
      members: ['people-teammate'],
    };

    before(async () => {
      const em = testOrm!.em.fork();
      const people: Array<[string, WorkspaceMember['role']]> = [
        ['people-lead', 'Member'],
        ['people-teammate', 'Member'],
        ['people-colleague', 'Member'],
        ['people-admin', 'Admin'],
      ];
      em.persist([
        ...people.flatMap(([id, role]) => [
          new Member({ id, email: `${id}@example.test`, name: id, role: 'Member' }),
          new WorkspaceMember({
            id: `one-${id}`,
            workspaceId: 'workspace-one',
            memberId: id,
            role,
          }),
        ]),
        new Workspace({
          id: 'workspace-colleague',
          name: 'Own Workspace',
          slug: 'workspace-colleague',
          ownerId: 'people-colleague',
          inviteCode: 'workspace-colleague-invite',
        }),
        new WorkspaceMember({
          id: 'own-people-colleague',
          workspaceId: 'workspace-colleague',
          memberId: 'people-colleague',
          role: 'Owner',
        }),
        new Team({
          id: 'team-colleague',
          name: 'Own Team',
          icon: 'circle',
          workspaceId: 'workspace-colleague',
        }),
      ]);
      await em.flush();
    });

    beforeEach(async () => {
      const em = testOrm!.em.fork();
      await em.nativeDelete(ProjectMember, { projectId: 'people-project' });
      await em.nativeDelete(Project, { id: 'people-project' });
      em.persist([
        new Project({
          id: 'people-project',
          name: 'People',
          teamId: 'team-one-a',
          leadId: 'people-lead',
          statusId: 'in-progress',
          statusCategory: 'started',
          priorityId: 'no-priority',
          healthId: 'no-update',
          percentComplete: 0,
          icon: 'Cuboid',
          description: [],
          resources: [],
        }),
        new ProjectMember({ projectId: 'people-project', memberId: 'people-teammate' }),
      ]);
      await em.flush();
    });

    for (const id of ['people-lead', 'people-admin', 'project-owner']) {
      it(`lets ${id} change both`, async () => {
        assert.equal((await send('get', url, id)).body.canManageMembers, true);
        const list = await send('get', '/circle/api/projects', id);
        assert.equal(
          list.body.find((project: { id: string }) => project.id === 'people-project')
            .canManageMembers,
          true,
        );
        const members = await send('put', `${url}/members`, id).send({
          memberIds: ['people-teammate', 'people-colleague'],
        });
        assert.equal(members.status, 200, JSON.stringify(members.body));
        // The lead hands the project over and sets its members in one request.
        const both = await send('patch', url, id).send({
          leadId: 'people-colleague',
          memberIds: ['people-admin'],
        });
        assert.equal(both.status, 200, JSON.stringify(both.body));
        assert.deepEqual(await state(), {
          leadId: 'people-colleague',
          teamId: 'team-one-a',
          members: ['people-admin'],
        });
      });
    }

    for (const id of ['people-teammate', 'people-colleague']) {
      it(`stops ${id} from changing either`, async () => {
        assert.equal((await send('get', url, id)).body.canManageMembers, false);
        const list = await send('get', '/circle/api/projects', id);
        assert.equal(
          list.body.find((project: { id: string }) => project.id === 'people-project')
            .canManageMembers,
          false,
        );
        const attempts = await Promise.all([
          send('put', `${url}/members`, id).send({ memberIds: [id] }),
          send('patch', url, id).send({ memberIds: [id] }),
          send('patch', url, id).send({ leadId: id }),
        ]);
        assert.deepEqual(
          attempts.map((response) => response.status),
          [403, 403, 403],
        );
        assert.deepEqual(await state(), initial);
        assert.equal((await send('get', `${url}/members`, id)).status, 200);
      });
    }

    it('still lets other members edit the rest of the project', async () => {
      const response = await send('patch', url, 'people-colleague').send({
        name: 'Renamed',
        leadId: 'people-lead',
      });
      assert.equal(response.status, 200, JSON.stringify(response.body));
      assert.equal(response.body.name, 'Renamed');
      assert.deepEqual(await state(), initial);
    });

    it('stops a member from moving the project to a workspace they own', async () => {
      const response = await send('patch', url, 'people-colleague').send({
        teamId: 'team-colleague',
        teamIds: ['team-colleague'],
      });
      assert.equal(response.status, 403, JSON.stringify(response.body));
      assert.deepEqual(await state(), initial);
      const sameWorkspace = await send('patch', url, 'people-colleague').send({
        teamId: 'team-one-b',
      });
      assert.equal(sameWorkspace.status, 200, JSON.stringify(sameWorkspace.body));
    });

    it('lets admins change an update that someone else posted, and nobody else', async () => {
      const posted = await send('post', `${url}/updates`, 'people-teammate').send({
        health: 'on-track',
        blocks: [{ type: 'paragraph', text: 'Original' }],
      });
      assert.equal(posted.status, 201, JSON.stringify(posted.body));
      const updateUrl = `${url}/updates/${posted.body.updates[0].id}`;

      const refused = await Promise.all([
        send('patch', updateUrl, 'people-colleague').send({ health: 'off-track' }),
        send('delete', updateUrl, 'people-colleague'),
        send('patch', updateUrl, 'people-lead').send({ health: 'off-track' }),
      ]);
      assert.deepEqual(
        refused.map((response) => response.status),
        [403, 403, 403],
      );

      const edited = await send('patch', updateUrl, 'people-admin').send({
        health: 'at-risk',
      });
      assert.equal(edited.status, 200, JSON.stringify(edited.body));
      assert.equal(edited.body.updates[0].health, 'at-risk');
      assert.equal(edited.body.updates[0].authorId, 'people-teammate');

      const deleted = await send('delete', updateUrl, 'project-owner');
      assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
      assert.deepEqual(deleted.body.updates, []);
    });
  });
});
