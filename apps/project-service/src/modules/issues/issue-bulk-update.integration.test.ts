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
import { IssuesController } from './issues.controller';
import { IssuesService } from './issues.service';
import {
  Issue,
  IssueActivity,
  IssueStatus,
  Member,
  MemberPreference,
  Project,
  Team,
  TeamMember,
  Workspace,
  WorkspaceMember,
} from '../../data-access';
import { ALL_ENTITIES } from '../../data-access/all.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { WorkspacesService } from '../workspaces/workspaces.service';

const TEST_JWT_SECRET = 'circle-local-issue-persistence-test-secret';
let testOrm: MikroORM<PostgreSqlDriver> | undefined;
let testSchema: string | undefined;

// tsx does not emit Nest's design:paramtypes metadata; bind the controller token explicitly.
Inject(IssuesService)(IssuesController, undefined, 0);

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({ secret: TEST_JWT_SECRET }),
  ],
  controllers: [IssuesController],
  providers: [
    {
      provide: EntityManager,
      useFactory: () => {
        if (!testOrm)
          throw new Error('Local issue persistence database is not initialized');
        return testOrm.em;
      },
    },
    {
      provide: WorkspacesService,
      useFactory: (em: EntityManager) => new WorkspacesService(em),
      inject: [EntityManager],
    },
    {
      provide: IssuesService,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new IssuesService(em, workspaces),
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
class IssuePersistenceTestModule {}

describe('Issue bulk update persistence and authorization', () => {
  let app: INestApplication | undefined;
  let ownerToken: string;
  let outsiderToken: string;

  before(async () => {
    const databaseUrl = process.env.ISSUE_PERSISTENCE_TEST_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error(
        'ISSUE_PERSISTENCE_TEST_DATABASE_URL must point to the local test database',
      );
    }

    const connection = new URL(databaseUrl);
    const databaseName = connection.pathname.slice(1);
    const localHosts = new Set(['127.0.0.1', 'localhost', '::1']);
    if (connection.protocol !== 'postgres:' && connection.protocol !== 'postgresql:') {
      throw new Error('Issue persistence tests require a local PostgreSQL URL');
    }
    if (
      !localHosts.has(connection.hostname) ||
      databaseName !== 'circle_test' ||
      decodeURIComponent(connection.username) !== 'circle_test'
    ) {
      throw new Error(
        'Issue persistence tests only connect to the local circle_test database as circle_test',
      );
    }

    testSchema = `issue_test_${randomUUID().replaceAll('-', '')}`;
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
    em.persist([
      new Member({
        id: 'member-owner',
        email: 'owner@example.test',
        name: 'Workspace Owner',
        role: 'Member',
      }),
      new Member({
        id: 'member-outsider',
        email: 'outsider@example.test',
        name: 'Outside Member',
        role: 'Member',
      }),
      new Member({
        id: 'member-workspace-only',
        email: 'workspace-only@example.test',
        name: 'Workspace Only',
        role: 'Member',
      }),
      new Workspace({
        id: 'workspace-test',
        name: 'Issue Persistence Test',
        slug: 'issue-persistence-test',
        ownerId: 'member-owner',
        inviteCode: 'issue-persistence-test-invite',
      }),
      new WorkspaceMember({
        id: 'workspace-member-owner',
        workspaceId: 'workspace-test',
        memberId: 'member-owner',
        role: 'Owner',
      }),
      new WorkspaceMember({
        id: 'workspace-member-assignee',
        workspaceId: 'workspace-test',
        memberId: 'member-workspace-only',
        role: 'Member',
      }),
      new Team({
        id: 'team-test',
        name: 'Test Team',
        icon: 'circle',
        workspaceId: 'workspace-test',
      }),
      new Team({
        id: 'team-other',
        name: 'Other Test Team',
        icon: 'circle',
        workspaceId: 'workspace-test',
      }),
      new Team({
        id: 'team-filter',
        name: 'Issue Filter Test Team',
        icon: 'circle',
        workspaceId: 'workspace-test',
        estimateEnabled: true,
        estimateZero: true,
      }),
      new TeamMember({ teamId: 'team-test', memberId: 'member-owner' }),
      new TeamMember({ teamId: 'team-other', memberId: 'member-owner' }),
      new TeamMember({ teamId: 'team-filter', memberId: 'member-owner' }),
      new IssueStatus({
        id: 'status-todo',
        teamId: 'team-test',
        name: 'Todo',
        color: '#777777',
        category: 'unstarted',
      }),
      new IssueStatus({
        id: 'status-backlog',
        teamId: 'team-test',
        name: 'Backlog',
        color: '#777777',
        category: 'backlog',
      }),
      new IssueStatus({
        id: 'status-started',
        teamId: 'team-test',
        name: 'In Progress',
        color: '#777777',
        category: 'started',
      }),
      new IssueStatus({
        id: 'status-foreign',
        teamId: 'team-other',
        name: 'Foreign team status',
        color: '#777777',
        category: 'started',
      }),
      new IssueStatus({
        id: 'status-filter',
        teamId: 'team-filter',
        name: 'Filter team backlog',
        color: '#777777',
        category: 'backlog',
      }),
      ...['ENG-1', 'ENG-2', 'ENG-3'].map(
        (identifier, index) =>
          new Issue({
            id: `issue-${index + 1}`,
            identifier,
            title: `Persistence test issue ${index + 1}`,
            creatorId: 'member-owner',
            teamId: 'team-test',
            statusId: 'status-todo',
            statusCategory: 'unstarted',
            priorityId: 'no-priority',
          }),
      ),
      ...Array.from(
        { length: 205 },
        (_, index) =>
          new Issue({
            id: `filter-issue-${index + 1}`,
            identifier: `FLT-${String(index + 1).padStart(3, '0')}`,
            title: `Estimate filter issue ${index + 1}`,
            creatorId: 'member-owner',
            teamId: 'team-filter',
            statusId: 'status-filter',
            statusCategory: 'backlog',
            priorityId: 'no-priority',
            rank: String(index).padStart(6, '0'),
            estimate: index === 0 ? 0 : index === 204 ? 8 : undefined,
          }),
      ),
    ]);
    await em.flush();

    app = await NestFactory.create(IssuePersistenceTestModule, {
      abortOnError: false,
      logger: false,
    });
    app.use((_request, _response, next) => {
      if (!testOrm) throw new Error('Local issue persistence database was closed');
      RequestContext.create(testOrm.em, next);
    });
    await app.init();

    const jwtService = app.get(JwtService);
    ownerToken = await jwtService.signAsync({
      sub: 'member-owner',
      email: 'owner@example.test',
      name: 'Workspace Owner',
      role: 'Member',
    });
    outsiderToken = await jwtService.signAsync({
      sub: 'member-outsider',
      email: 'outsider@example.test',
      name: 'Outside Member',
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

  it('persists bulk API changes and activities while rejecting invalid or unauthorized updates', async () => {
    if (!testOrm || !app)
      throw new Error('Local issue persistence test setup did not complete');

    const identifiers = ['ENG-1', 'ENG-2', 'ENG-3'];
    const server = app.getHttpServer();
    const responses = await Promise.all(
      identifiers.map((identifier) =>
        request(server)
          .patch(`/issues/${identifier}`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ priorityId: 'urgent', statusId: 'status-backlog' })
          .expect(200),
      ),
    );
    assert.deepEqual(
      responses.map((response) => response.body.identifier),
      identifiers,
    );

    const em = testOrm.em.fork();
    const persistedIssues = await em.find(Issue, { identifier: { $in: identifiers } });
    assert.deepEqual(
      persistedIssues
        .sort((left, right) => left.identifier.localeCompare(right.identifier))
        .map((issue) => [
          issue.identifier,
          issue.priorityId,
          issue.statusId,
          issue.statusCategory,
        ]),
      identifiers.map((identifier) => [
        identifier,
        'urgent',
        'status-backlog',
        'backlog',
      ]),
    );

    const persistedActivities = await em.find(IssueActivity, {
      issueIdentifier: { $in: identifiers },
      event: 'priority',
    });
    assert.equal(persistedActivities.length, identifiers.length);
    assert.equal(
      persistedActivities.every((activity) => activity.actorId === 'member-owner'),
      true,
    );
    assert.equal(
      await em.count(IssueActivity, {
        issueIdentifier: { $in: identifiers },
        event: 'status',
      }),
      identifiers.length,
    );

    await request(server)
      .patch('/issues/ENG-1')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ priorityId: 'not-a-priority' })
      .expect(400);
    await request(server)
      .patch('/issues/ENG-1')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ statusId: 'status-foreign' })
      .expect(400);
    await request(server)
      .patch('/issues/ENG-3')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ priorityId: 'low' })
      .expect(404);
    await request(server).patch('/issues/ENG-2').send({ priorityId: 'low' }).expect(401);

    await em.clear();
    const unchangedIssues = await em.find(Issue, { identifier: { $in: identifiers } });
    assert.equal(
      unchangedIssues.every((issue) => issue.priorityId === 'urgent'),
      true,
    );
    assert.equal(
      unchangedIssues.every((issue) => issue.statusId === 'status-backlog'),
      true,
    );
    assert.equal(
      await em.count(IssueActivity, {
        issueIdentifier: { $in: identifiers },
        event: 'priority',
      }),
      identifiers.length,
    );
    assert.equal(
      await em.count(IssueActivity, {
        issueIdentifier: { $in: identifiers },
        event: 'status',
      }),
      identifiers.length,
    );
  });

  it('persists bulk assignment and unassignment while rejecting an out-of-scope assignee', async () => {
    if (!testOrm || !app)
      throw new Error('Local issue persistence test setup did not complete');

    const server = app.getHttpServer();
    await Promise.all(
      ['ENG-1', 'ENG-2'].map((identifier) =>
        request(server)
          .patch(`/issues/${identifier}`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ assigneeId: 'member-workspace-only' })
          .expect(200),
      ),
    );

    const em = testOrm.em.fork();
    const assignedIssues = await em.find(Issue, {
      identifier: { $in: ['ENG-1', 'ENG-2'] },
    });
    assert.equal(assignedIssues.length, 2);
    assert.equal(
      assignedIssues.every((issue) => issue.assigneeId === 'member-workspace-only'),
      true,
    );
    assert.equal(
      await em.count(IssueActivity, {
        issueIdentifier: { $in: ['ENG-1', 'ENG-2'] },
        event: 'assignment',
      }),
      2,
    );

    await request(server)
      .patch('/issues/ENG-1')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ assigneeId: null })
      .expect(200);
    await request(server)
      .patch('/issues/ENG-3')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ assigneeId: 'member-outsider' })
      .expect(400);

    em.clear();
    const updatedIssues = await em.find(Issue, {
      identifier: { $in: ['ENG-1', 'ENG-2', 'ENG-3'] },
    });
    const byIdentifier = new Map(updatedIssues.map((issue) => [issue.identifier, issue]));
    assert.equal(byIdentifier.get('ENG-1')?.assigneeId ?? null, null);
    assert.equal(byIdentifier.get('ENG-2')?.assigneeId, 'member-workspace-only');
    assert.equal(byIdentifier.get('ENG-3')?.assigneeId ?? null, null);
    assert.equal(
      await em.count(IssueActivity, {
        issueIdentifier: { $in: ['ENG-1', 'ENG-2'] },
        event: 'assignment',
      }),
      3,
    );
  });

  it('applies estimate filters before the default issue-list cap', async () => {
    if (!app) throw new Error('Local issue persistence test setup did not complete');

    const server = app.getHttpServer();
    const unfiltered = await request(server)
      .get('/issues')
      .query({ teamId: 'team-filter', workspaceId: 'workspace-test' })
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    assert.equal(unfiltered.body.length, 200);
    assert.equal(
      unfiltered.body.some(
        (issue: { identifier: string }) => issue.identifier === 'FLT-205',
      ),
      false,
    );

    const filters = JSON.stringify([
      { columnId: 'estimate', type: 'number', operator: 'is', values: [8] },
    ]);
    const filtered = await request(server)
      .get('/issues')
      .query({
        teamId: 'team-filter',
        workspaceId: 'workspace-test',
        advancedFilters: filters,
      })
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    assert.deepEqual(
      filtered.body.map((issue: { identifier: string; estimate: number | null }) => [
        issue.identifier,
        issue.estimate,
      ]),
      [['FLT-205', 8]],
    );

    // A page is cut from the matches, not from the issues before filtering.
    const firstMatch = await request(server)
      .get('/issues')
      .query({ teamId: 'team-filter', advancedFilters: filters, limit: 1 })
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    assert.deepEqual(
      firstMatch.body.map((issue: { identifier: string }) => issue.identifier),
      ['FLT-205'],
    );

    const zeroFiltered = await request(server)
      .get('/issues')
      .query({
        teamId: 'team-filter',
        workspaceId: 'workspace-test',
        advancedFilters: JSON.stringify([
          { columnId: 'estimate', type: 'number', operator: 'is', values: [0] },
        ]),
      })
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    assert.deepEqual(
      zeroFiltered.body.map((issue: { identifier: string; estimate: number | null }) => [
        issue.identifier,
        issue.estimate,
      ]),
      [['FLT-001', 0]],
    );
  });

  it('applies persisted auto-assign preferences on create and on start', async () => {
    if (!testOrm || !app)
      throw new Error('Local issue persistence test setup did not complete');
    const server = app.getHttpServer();
    const auth = { Authorization: `Bearer ${ownerToken}` };

    const unassigned = await request(server)
      .post('/issues')
      .set(auth)
      .send({ title: 'No preference yet', teamId: 'team-test' })
      .expect(201);
    assert.equal(unassigned.body.assigneeId ?? null, null);

    await testOrm.em
      .fork()
      .persist(
        new MemberPreference({
          memberId: 'member-owner',
          autoAssignOnCreate: true,
          autoAssignOnStart: true,
        }),
      )
      .flush();

    const created = await request(server)
      .post('/issues')
      .set(auth)
      .send({ title: 'Auto assigned on create', teamId: 'team-test' })
      .expect(201);
    const explicit = await request(server)
      .post('/issues')
      .set(auth)
      .send({
        title: 'Explicit assignee wins',
        teamId: 'team-test',
        assigneeId: 'member-workspace-only',
      })
      .expect(201);

    await request(server)
      .patch(`/issues/${unassigned.body.identifier}`)
      .set(auth)
      .send({ statusId: 'status-started' })
      .expect(200);
    await request(server)
      .patch(`/issues/${explicit.body.identifier}`)
      .set(auth)
      .send({ statusId: 'status-started' })
      .expect(200);

    const em = testOrm.em.fork();
    const assigneeOf = async (identifier: string) =>
      (await em.findOneOrFail(Issue, { identifier })).assigneeId ?? null;
    assert.equal(await assigneeOf(created.body.identifier), 'member-owner');
    assert.equal(await assigneeOf(unassigned.body.identifier), 'member-owner');
    assert.equal(await assigneeOf(explicit.body.identifier), 'member-workspace-only');
  });
  it('lets any workspace member create a project issue without a team membership', async () => {
    if (!testOrm || !app)
      throw new Error('Local issue persistence test setup did not complete');

    const em = testOrm.em.fork();
    assert.equal(await em.count(TeamMember, { memberId: 'member-workspace-only' }), 0);
    em.persist(
      new Project({
        id: 'project-org-access',
        name: 'Org access project',
        teamId: 'team-test',
      }),
    );
    await em.flush();

    const workspaceOnlyToken = await app.get(JwtService).signAsync({
      sub: 'member-workspace-only',
      email: 'workspace-only@example.test',
      name: 'Workspace Only',
      role: 'Member',
    });
    const payload = { title: 'Created by org member', projectId: 'project-org-access' };
    const server = app.getHttpServer();

    const created = await request(server)
      .post('/issues')
      .set('Authorization', `Bearer ${workspaceOnlyToken}`)
      .send(payload)
      .expect(201);
    const issue = await em.findOneOrFail(Issue, { identifier: created.body.identifier });
    assert.equal(issue.creatorId, 'member-workspace-only');
    assert.equal(issue.projectId, 'project-org-access');
    assert.equal(issue.teamId, 'team-test');

    await request(server)
      .post('/issues')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send(payload)
      .expect(404);
    assert.equal(await em.count(Issue, { projectId: 'project-org-access' }), 1);
  });

  it('records when an issue entered its current status and exposes update timestamps', async () => {
    if (!testOrm || !app)
      throw new Error('Local issue persistence test setup did not complete');
    const server = app.getHttpServer();
    const auth = { Authorization: `Bearer ${ownerToken}` };

    const created = await request(server)
      .post('/issues')
      .set(auth)
      .send({ title: 'Track status time', teamId: 'team-test' })
      .expect(201);
    const identifier: string = created.body.identifier;
    const readIssue = () => testOrm!.em.fork().findOneOrFail(Issue, { identifier });

    const initial = await readIssue();
    assert.ok(initial.statusChangedAt instanceof Date, 'creation sets statusChangedAt');
    const enteredAt = initial.statusChangedAt.getTime();

    await request(server)
      .patch(`/issues/${identifier}`)
      .set(auth)
      .send({ priorityId: 'high' })
      .expect(200);
    assert.equal(
      (await readIssue()).statusChangedAt?.getTime(),
      enteredAt,
      'a non-status edit keeps the status entry time',
    );

    await request(server)
      .patch(`/issues/${identifier}`)
      .set(auth)
      .send({ statusId: 'status-started' })
      .expect(200);
    const moved = await readIssue();
    assert.ok(
      (moved.statusChangedAt?.getTime() ?? 0) > enteredAt,
      'a status change moves the status entry time forward',
    );

    const list = await request(server)
      .get('/issues')
      .query({ teamId: 'team-test' })
      .set(auth)
      .expect(200);
    const listed = (list.body as Array<Record<string, unknown>>).find(
      (issue) => issue.identifier === identifier,
    );
    assert.equal(listed?.statusChangedAt, moved.statusChangedAt?.toISOString());
    assert.equal(listed?.updatedAt, moved.updatedAt.toISOString());
  });
});
