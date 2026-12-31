/* oxlint-disable no-await-in-loop -- checks happen one after another, as they do in time */
import { MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { MonitorFailuresQueryDto } from './dto/monitor-history.dto';
import { MonitorChecksService, type MonitorNetwork } from './monitor-checks.service';
import { FAILURES_PER_PAGE, MonitorHistoryService } from './monitor-history.service';
import { MonitorsService } from './monitors.service';
import { HOUR_MS, startOfHour, UPTIME_WINDOWS, windowStart } from './uptime';
import {
  Member,
  ProjectMonitor,
  ProjectMonitorFailure,
  ProjectMonitorHour,
  ProjectMonitorIncident,
  WorkspaceMember,
} from '../../data-access';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import { seedIntegrationFixtures } from '../integrations/integration-test-fixtures';
import { WorkspacesService } from '../workspaces/workspaces.service';

const OWNER = 'member-owner';
const PLAIN = 'member-plain';
const OUTSIDER = 'member-outsider';
const URL_A = 'http://8.8.8.8/health?token=secret';
const MINUTE_MS = 60_000;

const status = (code: number) => (error: unknown) =>
  (error as { getStatus?: () => number }).getStatus?.() === code;

describe('Monitor history', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const monitors = () => {
    const em = fork();
    return new MonitorsService(em, new WorkspacesService(em));
  };
  const history = () => {
    const em = fork();
    return new MonitorHistoryService(em, new WorkspacesService(em));
  };
  const check = (
    at: Date,
    errorCode: string | null,
    network: Partial<MonitorNetwork> = {},
  ) =>
    new MonitorChecksService(fork()).run(at, {
      probe: async () =>
        errorCode === null ? null : { errorCode, durationMs: 5, detail: null },
      isOnline: async () => true,
      ...network,
    });
  const add = async (changes: Partial<ProjectMonitor> = {}) => {
    const monitor = new ProjectMonitor({
      projectId: 'project-a',
      name: 'API',
      url: URL_A,
      createdBy: OWNER,
      ...changes,
    });
    await fork().persist(monitor).flush();
    return monitor.id;
  };
  const recorded = (monitorId: string) =>
    fork().find(ProjectMonitorFailure, { monitorId }, { orderBy: { checkedAt: 'ASC' } });
  const failure = (monitorId: string, checkedAt: Date) =>
    new ProjectMonitorFailure({
      monitorId,
      checkedAt,
      errorCode: 'http_500',
      durationMs: 5,
    });

  before(async () => {
    orm = await createIntegrationTestOrm();
    const em = orm.em.fork();
    await seedIntegrationFixtures(em);
    em.persist([
      ...[PLAIN, OUTSIDER].map(
        (id) => new Member({ id, email: `${id}@example.test`, name: id, role: 'Member' }),
      ),
      new WorkspaceMember({
        id: 'wm-plain',
        workspaceId: 'workspace-a',
        memberId: PLAIN,
        role: 'Member',
      }),
    ]);
    await em.flush();
  });

  after(() => dropIntegrationTestOrm(orm));

  beforeEach(async () => {
    const em = fork();
    await em.nativeDelete(ProjectMonitorFailure, {});
    await em.nativeDelete(ProjectMonitorHour, {});
    await em.nativeDelete(ProjectMonitorIncident, {});
    await em.nativeDelete(ProjectMonitor, {});
  });

  describe('recording', () => {
    it('keeps one failed check with its reason after the server answers again', async () => {
      const id = await add();
      const now = Date.now();
      const at = (ago: number) => new Date(now - ago * MINUTE_MS);
      await check(at(3), null);
      await check(at(2), 'http_503', {
        probe: async () => ({
          errorCode: 'http_503',
          durationMs: 212,
          detail: '{"error":"maintenance"}',
        }),
      });
      await check(at(1), null);

      const { items, total } = await history().failures(
        'project-a',
        id,
        { window: 'day' },
        OWNER,
      );
      assert.equal(total, 1);
      assert.deepEqual(items, [
        {
          checkedAt: at(2),
          errorCode: 'http_503',
          durationMs: 212,
          detail: '{"error":"maintenance"}',
        },
      ]);
      assert.equal(await fork().count(ProjectMonitorIncident), 0);
    });

    it('leaves out checks that are not counted either', async () => {
      const id = await add();
      const at = new Date();
      await check(at, 'dns', { isOnline: async () => false });
      assert.deepEqual(await recorded(id), []);

      await Promise.all([check(at, 'dns'), check(at, 'dns')]);
      assert.equal((await recorded(id)).length, 1);

      await check(new Date(at.getTime() + MINUTE_MS), null, {
        probe: async () => {
          await monitors().update('project-a', id, { enabled: false }, OWNER);
          return { errorCode: 'http_500', durationMs: 5, detail: null };
        },
      });
      assert.equal((await recorded(id)).length, 1);
    });

    it('forgets failures after 90 days', async () => {
      const id = await add();
      const now = new Date();
      const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * HOUR_MS);
      await fork()
        .persist([failure(id, daysAgo(91)), failure(id, daysAgo(89))])
        .flush();
      await check(now, null);
      assert.deepEqual(
        (await recorded(id)).map(({ checkedAt }) => checkedAt),
        [daysAgo(89)],
      );
    });

    it('is deleted with its server only', async () => {
      const [removed, kept] = [await add(), await add({ name: 'Web' })];
      await check(new Date(), 'tls');
      await monitors().remove('project-a', removed, OWNER);
      assert.equal((await recorded(removed)).length, 0);
      assert.equal((await recorded(kept)).length, 1);
    });
  });

  describe('reading', () => {
    it('adds up to the percentages of the list', async () => {
      const id = await add();
      const now = new Date();
      const em = fork();
      for (const window of UPTIME_WINDOWS) {
        const first = windowStart(now, window);
        for (const hour of [first, new Date(first.getTime() - HOUR_MS)]) {
          em.persist([
            new ProjectMonitorHour({ monitorId: id, hour, checks: 60, failures: 1 }),
            failure(id, hour),
          ]);
        }
      }
      await em.flush();

      const [{ uptime }] = (await monitors().list('project-a', OWNER)).items;
      for (const [index, window] of UPTIME_WINDOWS.entries()) {
        const result = await history().hours('project-a', id, window, OWNER);
        const { items } = await history().failures('project-a', id, { window }, OWNER);
        assert.equal(result.uptime, uptime[window], window);
        assert.equal(result.failures, index * 2 + 1, window);
        assert.equal(result.checks, result.failures * 60, window);
        assert.equal(items.length, result.failures, window);
        assert.ok(result.hours.every(({ undetailed }) => undetailed === 0));
        assert.deepEqual(result.hours[0].hour, windowStart(now, window));
      }
    });

    it('tells how many failures of an hour have no reason', async () => {
      const id = await add();
      const hour = startOfHour(new Date());
      const lastMoment = new Date(hour.getTime() - 1);
      const previous = new Date(hour.getTime() - HOUR_MS);
      await fork()
        .persist([
          new ProjectMonitorHour({
            monitorId: id,
            hour: previous,
            checks: 60,
            failures: 2,
          }),
          new ProjectMonitorHour({ monitorId: id, hour, checks: 9, failures: 1 }),
          failure(id, lastMoment),
          failure(id, hour),
        ])
        .flush();
      const { hours } = await history().hours('project-a', id, 'day', OWNER);
      assert.deepEqual(
        hours.map(({ undetailed }) => undetailed),
        [1, 0],
      );
    });

    it('has no percentage before the first check', async () => {
      const id = await add();
      assert.deepEqual(await history().hours('project-a', id, 'month', OWNER), {
        checks: 0,
        failures: 0,
        uptime: null,
        hours: [],
      });
    });

    it('pages through failures without gaps or repeats', async () => {
      const id = await add();
      const now = Date.now();
      const times = Array.from(
        { length: FAILURES_PER_PAGE + 1 },
        (_, index) => new Date(now - index * MINUTE_MS),
      );
      await fork()
        .persist(times.map((time) => failure(id, time)))
        .flush();
      const read = (page?: number) =>
        history().failures('project-a', id, { window: 'day', page }, OWNER);
      const [first, second, third] = [await read(), await read(2), await read(3)];
      assert.equal(first.items.length, FAILURES_PER_PAGE);
      assert.deepEqual(
        [...first.items, ...second.items].map(({ checkedAt }) => checkedAt),
        times,
      );
      assert.deepEqual(third.items, []);
      for (const { total } of [first, second, third]) assert.equal(total, times.length);
    });

    it('shows answers to managers only, and nothing to people outside the project', async () => {
      const id = await add();
      await check(new Date(), null, {
        probe: async () => ({
          errorCode: 'http_500',
          durationMs: 5,
          detail: 'Cannot GET /health?token=secret',
        }),
      });
      const read = async (projectId: string, actorId: string) => [
        await history().hours(projectId, id, 'day', actorId),
        await history().failures(projectId, id, { window: 'day' }, actorId),
      ];
      const seen = JSON.stringify(await read('project-a', PLAIN));
      assert.ok(seen.includes('http_500'));
      assert.ok(!seen.includes('secret'));
      assert.ok(JSON.stringify(await read('project-a', OWNER)).includes('Cannot GET'));

      for (const [projectId, actorId] of [
        ['project-a', OUTSIDER],
        ['project-b', OWNER],
      ] as const) {
        await assert.rejects(history().hours(projectId, id, 'day', actorId), status(404));
        await assert.rejects(
          history().failures(projectId, id, { window: 'day' }, actorId),
          status(404),
        );
      }
    });

    it('validates requests', async () => {
      const errors = async (value: object) =>
        (await validate(plainToInstance(MonitorFailuresQueryDto, value))).map(
          (error) => error.property,
        );
      assert.deepEqual(await errors({ window: 'week' }), []);
      assert.deepEqual(await errors({ window: 'day', page: '2' }), []);
      assert.deepEqual(await errors({ window: 'year' }), ['window']);
      assert.deepEqual(await errors({}), ['window']);
      for (const page of ['0', '1.5', 'last']) {
        assert.deepEqual(await errors({ window: 'day', page }), ['page'], page);
      }
    });
  });
});
