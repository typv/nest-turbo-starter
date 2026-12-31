/* oxlint-disable no-await-in-loop -- checks happen one after another, as they do in time */
import { type EntityName, MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { UpdateMonitorAlertsDto } from './dto/monitor-alerts.dto';
import { MonitorAlertsService } from './monitor-alerts.service';
import { MonitorChecksService } from './monitor-checks.service';
import { MonitorsService } from './monitors.service';
import {
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationSubscription,
  Member,
  ProjectMonitor,
  ProjectMonitorAlerts,
  ProjectMonitorHour,
  ProjectMonitorIncident,
  type ServerEventPayload,
  TargetReminderSettings,
  WorkspaceLarkIntegration,
  WorkspaceLarkMember,
  WorkspaceMember,
  WorkspaceTelegramMember,
} from '../../data-access';
import { SERVER_EVENT_TYPES } from '../integrations/integration-event-catalog';
import { publishIntegrationEvent } from '../integrations/integration-event-publisher';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import {
  larkIntegration,
  larkSubscription,
  seedIntegrationFixtures,
  telegramSubscription,
} from '../integrations/integration-test-fixtures';
import { WorkspacesService } from '../workspaces/workspaces.service';

const OWNER = 'member-owner';
const minute = (count: number) => new Date(Date.UTC(2027, 0, 1, 8, count));

describe('Server alerts', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const save = async (...entities: object[]) => {
    await fork().persist(entities).flush();
  };
  const alerts = () => {
    const em = fork();
    return new MonitorAlertsService(em, new WorkspacesService(em));
  };
  const choose = (mentionMemberIds: string[], mentionAll = false) =>
    alerts().update('project-a', { mentionMemberIds, mentionAll }, OWNER);
  /** Each round uses a new service, as after a restart. */
  const check = async (from: number, to: number, errorCode: string | null) => {
    for (let at = from; at <= to; at += 1) {
      await new MonitorChecksService(fork()).run(minute(at), {
        probe: async () =>
          errorCode === null ? null : { errorCode, durationMs: 5, detail: null },
        isOnline: async () => true,
      });
    }
  };
  const addMonitor = async (projectId = 'project-a') => {
    const monitor = new ProjectMonitor({
      projectId,
      name: 'API',
      url: 'http://8.8.8.8:8080/health?token=secret',
      createdBy: OWNER,
    });
    await save(monitor);
    return monitor.id;
  };
  const projectLark = (overrides: Partial<IntegrationSubscription> = {}) =>
    larkSubscription('a', {
      scopeType: 'project',
      scopeId: 'project-a',
      eventFilter: [...SERVER_EVENT_TYPES],
      ...overrides,
    });
  const events = () =>
    fork().find(IntegrationEvent, {}, { orderBy: { createdAt: 'ASC', id: 'ASC' } });
  const payloads = async () =>
    (await events()).map((event) => event.payload as ServerEventPayload);
  /** What each group was sent, by destination. */
  const sent = async () => {
    const [deliveries, groups, all] = await Promise.all([
      fork().find(IntegrationDelivery, {}, { orderBy: { createdAt: 'ASC', id: 'ASC' } }),
      fork().find(IntegrationSubscription, {}),
      events(),
    ]);
    const result: Record<string, string[]> = {};
    for (const { subscriptionId, eventId } of deliveries) {
      const { destinationId } = groups.find((group) => group.id === subscriptionId)!;
      (result[destinationId] ??= []).push(
        all.find((event) => event.id === eventId)!.eventType,
      );
    }
    return result;
  };

  before(async () => {
    orm = await createIntegrationTestOrm();
    await seedIntegrationFixtures(fork());
    for (const [id, role] of [
      ['an', 'Member'],
      ['binh', 'Member'],
      ['left', null],
    ] as const) {
      await save(
        new Member({ id, email: `${id}@example.test`, name: id, role: 'Member' }),
      );
      if (!role) continue;
      const workspaceId = 'workspace-a';
      await save(
        new WorkspaceMember({ id: `wm-${id}`, workspaceId, memberId: id, role }),
      );
    }
  });
  after(() => dropIntegrationTestOrm(orm));
  beforeEach(async () => {
    const em = fork();
    for (const entity of [
      IntegrationDelivery,
      IntegrationEvent,
      IntegrationSubscription,
      ProjectMonitorAlerts,
      ProjectMonitorHour,
      ProjectMonitorIncident,
      ProjectMonitor,
      TargetReminderSettings,
      WorkspaceLarkIntegration,
      WorkspaceLarkMember,
      WorkspaceTelegramMember,
    ]) {
      await em.nativeDelete(entity as EntityName<object>, {});
    }
    await save(larkIntegration('a'));
  });

  it('tells each group of the project once when it goes down and once when it is back', async () => {
    await save(
      telegramSubscription('a'),
      projectLark(),
      // Follow something else: another project, and the targets of the workspace.
      telegramSubscription('b'),
      larkSubscription('a', { destinationId: 'oc_targets' }),
    );
    await addMonitor();
    await check(0, 2, 'http_503');
    assert.equal((await events()).length, 1);
    await check(3, 6, 'http_500');
    await check(7, 8, null);
    await check(9, 10, 'timeout');

    const both = ['project.server_down', 'project.server_recovered'];
    assert.deepEqual(await sent(), { '-1001': both, oc_a: both });
    const [down, back] = await payloads();
    assert.deepEqual(down, {
      projectName: 'Project A',
      monitorName: 'API',
      host: '8.8.8.8:8080',
      errorCode: 'http_503',
      startedAt: minute(0).toISOString(),
      endedAt: null,
      timezone: 'Asia/Ho_Chi_Minh',
      mentions: [],
      mentionAll: false,
      path: '/ws-a/project/project-a/uptime',
    });
    assert.equal(back.startedAt, minute(0).toISOString());
    assert.equal(back.endedAt, minute(7).toISOString());
    assert.ok(!JSON.stringify(await events()).includes('secret'));
  });

  it('does not announce a server that was changed or paused while down as back', async () => {
    await save(telegramSubscription('a'));
    const id = await addMonitor();
    const service = () => {
      const em = fork();
      return new MonitorsService(em, new WorkspacesService(em));
    };
    await check(0, 2, 'dns');
    await service().update('project-a', id, { enabled: false }, OWNER);
    await service().update('project-a', id, { enabled: true }, OWNER);
    await check(3, 3, null);
    assert.deepEqual(await sent(), { '-1001': ['project.server_down'] });
  });

  it('skips paused groups, groups that opted out, and Lark while it is off', async () => {
    await save(
      telegramSubscription('a', { eventFilter: ['issue.created'] }),
      telegramSubscription('a', { destinationId: '-1003', status: 'disabled' }),
      telegramSubscription('a', { destinationId: '-1004' }),
      projectLark(),
    );
    await fork().nativeUpdate(WorkspaceLarkIntegration, {}, { enabled: false });
    await addMonitor();
    await check(0, 2, 'tls');
    assert.deepEqual(await sent(), { '-1004': ['project.server_down'] });
  });

  it('records outages of projects without groups', async () => {
    await addMonitor();
    await check(0, 2, 'tls');
    assert.equal(await fork().count(ProjectMonitorIncident, {}), 1);
    assert.equal((await events()).length, 0);
  });

  it('keeps issue activity out of the Lark groups of a project', async () => {
    await save(telegramSubscription('a'), projectLark());
    const em = fork();
    await publishIntegrationEvent(em, {
      projectId: 'project-a',
      eventType: 'issue.created',
      actorId: OWNER,
      summary: 'x',
    });
    await em.flush();
    assert.deepEqual(await sent(), { '-1001': ['issue.created'] });
  });

  it('records nothing when the message cannot be queued, and tries again', async () => {
    await save(telegramSubscription('a'));
    const id = await addMonitor();
    await check(0, 1, 'tls');
    const table = `"${orm!.config.get('schema')}"."integration_deliveries"`;
    const connection = orm!.em.getConnection();
    await connection.execute(
      `alter table ${table} add constraint no_rows check (false) not valid`,
    );
    try {
      await check(2, 2, 'tls');
    } finally {
      await connection.execute(`alter table ${table} drop constraint no_rows`);
    }
    const monitor = await fork().findOneOrFail(ProjectMonitor, { id });
    assert.equal(monitor.failureStreak, 2);
    assert.equal(await fork().count(ProjectMonitorIncident, {}), 0);
    assert.equal((await events()).length, 0);

    await check(3, 3, 'tls');
    assert.deepEqual(await sent(), { '-1001': ['project.server_down'] });
  });

  it('tags the chosen people, with the accounts they have, only when it goes down', async () => {
    const workspaceId = 'workspace-a';
    await save(
      telegramSubscription('a'),
      new WorkspaceLarkMember({ id: 'l1', workspaceId, memberId: 'an', openId: 'ou_an' }),
      // Would tag everyone.
      new WorkspaceLarkMember({ id: 'l2', workspaceId, memberId: 'binh', openId: 'all' }),
      new WorkspaceTelegramMember({ workspaceId, memberId: 'binh', username: 'binh_t' }),
      new TargetReminderSettings({
        workspaceId,
        timezone: 'Asia/Tokyo',
        updatedBy: OWNER,
      }),
      // Has left the workspace since.
      new ProjectMonitorAlerts({
        projectId: 'project-a',
        mentionMemberIds: ['binh', 'left', 'an'],
        mentionAll: true,
        updatedBy: OWNER,
      }),
    );
    await addMonitor();
    await check(0, 2, 'tls');
    await check(3, 3, null);
    const [down, back] = await payloads();
    assert.deepEqual(down.mentions, [
      { name: 'an', openId: 'ou_an', telegramUsername: null },
      { name: 'binh', openId: null, telegramUsername: 'binh_t' },
    ]);
    assert.equal(down.mentionAll, true);
    assert.equal(down.timezone, 'Asia/Tokyo');
    assert.deepEqual([back.mentions, back.mentionAll], [[], false]);
  });

  it('saves whom to tag, without sending anything about a current outage', async () => {
    await save(telegramSubscription('a'), projectLark());
    await addMonitor();
    await check(0, 2, 'tls');
    const initial = await alerts().get('project-a', OWNER);
    assert.deepEqual(initial.mentionMemberIds, []);
    assert.equal(initial.mentionAll, false);
    assert.deepEqual(initial.groups, { lark: 1, telegram: 1 });
    assert.deepEqual(
      initial.people.map((person) => person.id),
      ['an', 'binh', 'member-owner'],
    );

    const saved = await choose(['an'], true);
    assert.deepEqual([saved.mentionMemberIds, saved.mentionAll], [['an'], true]);
    await choose(['binh']);
    await check(3, 4, 'tls');
    assert.equal((await events()).length, 1);
    const latest = await alerts().get('project-a', OWNER);
    assert.deepEqual([latest.mentionMemberIds, latest.mentionAll], [['binh'], false]);
  });

  it('is changed by managers only, for members of the workspace only', async () => {
    await choose(['binh']);
    const update = { mentionMemberIds: ['an'], mentionAll: false };
    await assert.rejects(alerts().update('project-a', update, 'an'), { status: 403 });
    const seen = await alerts().get('project-a', 'an');
    assert.equal(seen.canManage, false);
    assert.deepEqual(
      seen.people.map((person) => person.id),
      ['binh'],
    );
    await assert.rejects(alerts().get('project-a', 'left'), { status: 404 });
    for (const id of ['left', 'missing']) {
      await assert.rejects(choose(['an', id]), { status: 400 });
    }
    assert.deepEqual((await alerts().get('project-a', OWNER)).mentionMemberIds, ['binh']);
  });

  it('lets a server have its own settings instead of those of the project', async () => {
    await save(telegramSubscription('a'));
    await choose(['an'], true);
    const [own, silent, following] = [
      await addMonitor(),
      await addMonitor(),
      await addMonitor(),
    ];
    const giveOwn = (id: string, mentionMemberIds: string[], mentionAll = false) =>
      alerts().updateForMonitor('project-a', id, { mentionMemberIds, mentionAll }, OWNER);
    const saved = await giveOwn(own, ['binh']);
    assert.deepEqual(
      [saved.isOwn, saved.mentionMemberIds, saved.mentionAll],
      [true, ['binh'], false],
    );
    // Own settings without anyone mean nobody, not the project's choice.
    await giveOwn(silent, []);
    const inherited = await alerts().getForMonitor('project-a', following, OWNER);
    assert.deepEqual(
      [inherited.isOwn, inherited.mentionMemberIds, inherited.mentionAll],
      [false, ['an'], true],
    );
    // A later choice for the project leaves the servers with their own settings alone.
    await choose(['member-owner']);

    await check(0, 2, 'tls');
    const tagged = (await payloads())
      .map(({ mentions, mentionAll }) => [
        ...mentions.map(({ name }) => name),
        mentionAll,
      ])
      .toSorted((a, b) => String(a).localeCompare(String(b)));
    const owner = (await fork().findOneOrFail(Member, { id: OWNER })).name;
    assert.deepEqual(
      tagged,
      [['binh', false], [false], [owner, false]].toSorted((a, b) =>
        String(a).localeCompare(String(b)),
      ),
    );
    const em = fork();
    const listed = await new MonitorsService(em, new WorkspacesService(em)).list(
      'project-a',
      OWNER,
    );
    assert.deepEqual(
      new Map(listed.items.map((item) => [item.id, item.hasOwnAlerts])),
      new Map([
        [own, true],
        [silent, true],
        [following, false],
      ]),
    );

    const reset = await alerts().updateForMonitor('project-a', own, null, OWNER);
    assert.deepEqual([reset.isOwn, reset.mentionMemberIds], [false, [OWNER]]);
  });

  it('protects the settings of a server like those of the project', async () => {
    const id = await addMonitor();
    const elsewhere = await addMonitor('project-b');
    const dto = { mentionMemberIds: ['an'], mentionAll: false };
    const update = (monitorId: string, body: typeof dto | null, actor = OWNER) =>
      alerts().updateForMonitor('project-a', monitorId, body, actor);
    await assert.rejects(update(id, dto, 'an'), { status: 403 });
    await assert.rejects(update(id, null, 'an'), { status: 403 });
    await assert.rejects(update(id, { ...dto, mentionMemberIds: ['left'] }), {
      status: 400,
    });
    await assert.rejects(update(elsewhere, dto), { status: 404 });
    await assert.rejects(alerts().getForMonitor('project-a', elsewhere, OWNER), {
      status: 404,
    });
    await assert.rejects(alerts().getForMonitor('project-a', id, 'left'), {
      status: 404,
    });
    await update(id, dto);
    const seen = await alerts().getForMonitor('project-a', id, 'an');
    assert.deepEqual([seen.canManage, seen.isOwn, seen.people.length], [false, true, 1]);
  });

  it('validates requests', async () => {
    const errors = async (body: object) =>
      (
        await validate(
          plainToInstance(UpdateMonitorAlertsDto, body, {
            enableImplicitConversion: true,
          }),
        )
      ).map((error) => error.property);
    assert.deepEqual(await errors({ mentionMemberIds: [], mentionAll: false }), []);
    assert.deepEqual(
      await errors({ mentionMemberIds: ['a', 'a'], mentionAll: 'false' }),
      ['mentionMemberIds', 'mentionAll'],
    );
    assert.deepEqual(await errors({}), ['mentionMemberIds', 'mentionAll']);
  });
});
