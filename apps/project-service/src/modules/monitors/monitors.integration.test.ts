/* oxlint-disable no-await-in-loop -- checks happen one after another, as they do in time */
import { MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { CreateMonitorDto, UpdateMonitorDto } from './dto/monitor.dto';
import { MonitorChecksService, type MonitorNetwork } from './monitor-checks.service';
import { MonitorsService } from './monitors.service';
import {
  Member,
  Project,
  ProjectMonitor,
  ProjectMonitorHour,
  ProjectMonitorIncident,
  WorkspaceMember,
} from '../../data-access';
import { Migration20261230130000 } from '../../database/migrations/Migration20261230130000';
import { Migration20261230140000 } from '../../database/migrations/Migration20261230140000';
import { Migration20261231120000 } from '../../database/migrations/Migration20261231120000';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import { seedIntegrationFixtures } from '../integrations/integration-test-fixtures';
import { WorkspacesService } from '../workspaces/workspaces.service';

const OWNER = 'member-owner';
const PLAIN = 'member-plain';
const OUTSIDER = 'member-outsider';
/** A public address, so nothing has to be looked up. */
const URL_A = 'http://8.8.8.8/health?token=secret';
const minute = (count: number) => new Date(Date.UTC(2027, 0, 1, 8, count));

const failed = (errorCode: string) => ({ errorCode, durationMs: 5, detail: null });

const status = (code: number) => (error: unknown) =>
  (error as { getStatus?: () => number }).getStatus?.() === code;

describe('Project monitors', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const service = () => {
    const em = fork();
    return new MonitorsService(em, new WorkspacesService(em));
  };
  /** Each round uses a new service, as after a restart. */
  const check = (
    at: Date,
    errorCode: string | null,
    network: Partial<MonitorNetwork> = {},
  ) =>
    new MonitorChecksService(fork()).run(at, {
      probe: async () => (errorCode === null ? null : failed(errorCode)),
      isOnline: async () => true,
      ...network,
    });
  const add = async (changes: Partial<ProjectMonitor> = {}) => {
    const em = fork();
    const monitor = new ProjectMonitor({
      projectId: 'project-a',
      name: 'API',
      url: URL_A,
      createdBy: OWNER,
      ...changes,
    });
    await em.persist(monitor).flush();
    return monitor.id;
  };
  const load = (id: string) => fork().findOneOrFail(ProjectMonitor, { id });
  const incidents = () =>
    fork().find(ProjectMonitorIncident, {}, { orderBy: { startedAt: 'ASC' } });
  const checksOf = async (monitorId: string) => {
    const hours = await fork().find(ProjectMonitorHour, { monitorId });
    return {
      checks: hours.reduce((sum, hour) => sum + hour.checks, 0),
      failures: hours.reduce((sum, hour) => sum + hour.failures, 0),
    };
  };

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
    await em.nativeDelete(ProjectMonitorHour, {});
    await em.nativeDelete(ProjectMonitorIncident, {});
    await em.nativeDelete(ProjectMonitor, {});
    await em.nativeUpdate(
      Project,
      { id: 'project-a' },
      { deletedAt: null },
      { filters: { softDelete: false } },
    );
  });

  describe('checks', () => {
    it('opens one outage on the third failure and closes it on the first success', async () => {
      const id = await add();
      await check(minute(0), null);
      for (const at of [1, 2]) await check(minute(at), 'http_503');
      assert.equal((await incidents()).length, 0);
      for (const at of [3, 4, 5]) await check(minute(at), 'http_503');

      const [open, ...others] = await incidents();
      assert.equal(others.length, 0);
      assert.deepEqual(open.startedAt, minute(1));
      assert.equal(open.endedAt, null);
      assert.equal(open.errorCode, 'http_503');
      assert.equal((await load(id)).status, 'down');

      await check(minute(6), null);
      assert.deepEqual((await incidents())[0].endedAt, minute(6));
      const monitor = await load(id);
      assert.equal(monitor.status, 'up');
      assert.equal(monitor.lastErrorCode, null);
      assert.deepEqual(monitor.lastCheckedAt, minute(6));
      assert.deepEqual(await checksOf(id), { checks: 7, failures: 5 });
    });

    it('splits the counts by hour', async () => {
      const id = await add();
      await check(minute(59), null);
      await check(minute(60), 'timeout');
      const hours = await fork().find(
        ProjectMonitorHour,
        { monitorId: id },
        { orderBy: { hour: 'ASC' } },
      );
      assert.deepEqual(
        hours.map(({ hour, checks, failures }) => [hour, checks, failures]),
        [
          [minute(0), 1, 0],
          [minute(60), 1, 1],
        ],
      );
    });

    it('counts a round once when two instances run it', async () => {
      const id = await add();
      await Promise.all([check(minute(0), null), check(minute(0), null)]);
      assert.equal((await checksOf(id)).checks, 1);
    });

    it('counts the next round after a slow answer', async () => {
      const id = await add();
      await check(minute(0), null, {
        probe: async () => {
          await new Promise((resolve) => setTimeout(resolve, 50));
          return null;
        },
      });
      await check(minute(1), null);
      assert.equal((await checksOf(id)).checks, 2);
    });

    it('leaves out failures while Circle itself is offline', async () => {
      const id = await add();
      let questions = 0;
      await add({ name: 'Web', url: 'http://8.8.4.4/' });
      for (const at of [0, 1, 2, 3]) {
        await check(minute(at), 'dns', {
          isOnline: async () => {
            questions += 1;
            return false;
          },
        });
      }
      assert.deepEqual(await checksOf(id), { checks: 0, failures: 0 });
      assert.equal((await load(id)).status, 'pending');
      assert.equal(questions, 4, 'asked once per round');
    });

    it('drops the result when the monitor changed during the call', async () => {
      const during = (change: (id: string) => Promise<unknown>) => async () => {
        const id = await add();
        await check(minute(0), null, {
          probe: async () => {
            await change(id);
            return failed('http_500');
          },
        });
        return checksOf(id);
      };
      const none = { checks: 0, failures: 0 };
      const url = 'http://8.8.4.4/';
      assert.deepEqual(
        await during((id) => service().update('project-a', id, { url }, OWNER))(),
        none,
      );
      await fork().nativeDelete(ProjectMonitor, {});
      assert.deepEqual(
        await during((id) =>
          service().update('project-a', id, { enabled: false }, OWNER),
        )(),
        none,
      );
      await fork().nativeDelete(ProjectMonitor, {});
      assert.deepEqual(
        await during((id) => service().remove('project-a', id, OWNER))(),
        none,
      );
    });

    it('does not call paused servers or those of deleted projects', async () => {
      await add({ enabled: false });
      await add();
      await fork().nativeUpdate(Project, { id: 'project-a' }, { deletedAt: new Date() });
      await check(minute(0), null, {
        probe: () => assert.fail('must not be called'),
      });
    });

    it('records other servers while one hangs or cannot be recorded', async () => {
      const slow = await add({ url: 'http://8.8.8.8/slow' });
      const broken = await add({ url: 'http://8.8.8.8/broken' });
      const fast = await add({ url: 'http://8.8.8.8/fast' });
      let release = () => {};
      const hanging = new Promise<ReturnType<typeof failed>>((resolve) => {
        release = () => resolve(failed('timeout'));
      });
      const round = check(minute(0), null, {
        probe: (url) => {
          if (url.endsWith('slow')) return hanging;
          if (url.endsWith('broken')) throw new Error('unexpected');
          return Promise.resolve(null);
        },
      });
      const deadline = Date.now() + 5_000;
      while ((await checksOf(fast)).checks === 0 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.equal((await checksOf(fast)).checks, 1);
      assert.equal((await checksOf(slow)).checks, 0);
      release();
      await round;
      assert.equal((await checksOf(slow)).failures, 1);
      assert.equal((await checksOf(broken)).checks, 0);
    });

    it('forgets results and finished outages after 90 days', async () => {
      const id = await add();
      const old = new Date(minute(0).getTime() - 91 * 24 * 60 * 60_000);
      const em = fork();
      em.persist([
        new ProjectMonitorHour({ monitorId: id, hour: old, checks: 60 }),
        new ProjectMonitorIncident({
          monitorId: id,
          startedAt: old,
          endedAt: old,
          errorCode: 'dns',
        }),
        new ProjectMonitorIncident({ monitorId: id, startedAt: old, errorCode: 'tls' }),
      ]);
      await em.flush();
      await check(minute(0), 'tls');
      assert.equal((await checksOf(id)).checks, 1);
      assert.deepEqual(
        (await incidents()).map((incident) => incident.errorCode),
        ['tls'],
      );
    });
  });

  describe('management', () => {
    it('adds, lists, renames, pauses and deletes a server', async () => {
      const created = await service().create(
        'project-a',
        { name: 'API', url: `${URL_A}#part` },
        OWNER,
      );
      assert.equal(created.url, URL_A);
      assert.equal(created.host, '8.8.8.8');
      assert.deepEqual(created.uptime, { day: null, week: null, month: null });

      const now = Date.now();
      for (const ago of [4, 3, 2, 1]) {
        await check(new Date(now - ago * 60_000), 'http_500');
      }
      const renamed = await service().update(
        'project-a',
        created.id,
        { name: 'Main API' },
        OWNER,
      );
      assert.equal(renamed.name, 'Main API');
      assert.equal(renamed.status, 'down');
      assert.equal(renamed.uptime.day, 0);
      assert.equal(renamed.incidents[0].endedAt, null);

      const paused = await service().update(
        'project-a',
        created.id,
        { enabled: false },
        OWNER,
      );
      assert.equal(paused.status, 'pending');
      assert.notEqual(paused.incidents[0].endedAt, null);
      assert.equal(paused.uptime.day, 0, 'the history stays');

      await service().remove('project-a', created.id, OWNER);
      assert.deepEqual((await service().list('project-a', OWNER)).items, []);
      assert.equal(await fork().count(ProjectMonitorHour), 0);
      assert.equal(await fork().count(ProjectMonitorIncident), 0);
    });

    it('lets members read without the full address, and hides the project from others', async () => {
      const id = await add();
      const { canManage, items } = await service().list('project-a', PLAIN);
      assert.equal(canManage, false);
      assert.equal(items[0].url, null);
      assert.equal(items[0].host, '8.8.8.8');
      assert.ok(!JSON.stringify(items).includes('secret'));

      const dto = { name: 'API', url: URL_A };
      for (const [actor, code] of [
        [PLAIN, 403],
        [OUTSIDER, 404],
      ] as const) {
        await assert.rejects(service().create('project-a', dto, actor), status(code));
        await assert.rejects(service().update('project-a', id, dto, actor), status(code));
        await assert.rejects(service().remove('project-a', id, actor), status(code));
      }
      await assert.rejects(service().list('project-a', OUTSIDER), status(404));
    });

    it('does not reach a server through another project', async () => {
      const id = await add();
      await assert.rejects(
        service().update('project-b', id, { name: 'x' }, OWNER),
        status(404),
      );
      await assert.rejects(service().remove('project-b', id, OWNER), status(404));
      assert.deepEqual((await service().list('project-b', OWNER)).items, []);
    });

    it('lists the servers of a workspace by project', async () => {
      await add();
      await add({ projectId: 'project-b', name: 'Other workspace' });
      const em = fork();
      await em
        .persist(
          new Project({
            id: 'project-led',
            name: 'Led',
            teamId: 'team-a',
            leadId: PLAIN,
          }),
        )
        .flush();
      try {
        const owned = await service().listWorkspace('ws-a', OWNER);
        assert.deepEqual(
          owned.map(({ id, canManage, items }) => [id, canManage, items.length]),
          [
            ['project-led', true, 0],
            ['project-a', true, 1],
          ],
        );
        assert.equal(owned[1].name, 'Project A');
        assert.deepEqual(
          owned[1].items,
          (await service().list('project-a', OWNER)).items,
        );

        const seen = await service().listWorkspace('workspace-a', PLAIN);
        assert.deepEqual(
          seen.map((project) => project.canManage),
          [true, false],
        );
        assert.ok(!JSON.stringify(seen).includes('secret'));
        await assert.rejects(service().listWorkspace('ws-a', OUTSIDER), status(404));
      } finally {
        await fork().nativeDelete(Project, { id: 'project-led' });
      }
    });

    it('allows ten servers, also for requests at the same time', async () => {
      for (let index = 0; index < 9; index += 1) await add();
      const results = await Promise.allSettled(
        [1, 2].map(() =>
          service().create('project-a', { name: 'API', url: URL_A }, OWNER),
        ),
      );
      assert.deepEqual(results.map((result) => result.status).toSorted(), [
        'fulfilled',
        'rejected',
      ]);
      assert.equal(await fork().count(ProjectMonitor), 10);
    });

    it('refuses addresses that are not public web addresses', async () => {
      for (const url of [
        'example.com',
        'ftp://8.8.8.8/',
        'http://user:pass@8.8.8.8/',
        'http://10.0.0.1/',
        'http://2130706433/',
        'http://[::1]/',
        'http://localhost:9180/',
      ]) {
        await assert.rejects(
          service().create('project-a', { name: 'API', url }, OWNER),
          status(400),
          url,
        );
      }
      assert.equal(await fork().count(ProjectMonitor), 0);
    });

    it('validates requests', async () => {
      const errors = async (type: new () => object, value: object) =>
        (await validate(plainToInstance(type, value))).map((error) => error.property);
      assert.deepEqual(await errors(CreateMonitorDto, { name: ' ', url: '' }), [
        'name',
        'url',
      ]);
      assert.deepEqual(
        await errors(CreateMonitorDto, { name: 'x'.repeat(81), url: 'a' }),
        ['name'],
      );
      assert.deepEqual(await errors(UpdateMonitorDto, {}), []);
      assert.deepEqual(await errors(UpdateMonitorDto, { name: null, enabled: 'false' }), [
        'name',
        'enabled',
      ]);
    });
  });

  it('has migrations that match the entities', async () => {
    const connection = orm!.em.getConnection();
    const describeTables = async (schema: string) =>
      connection.execute(
        `select table_name, column_name, data_type, character_maximum_length, is_nullable
         from information_schema.columns
         where table_schema = ?
           and (table_name like 'project_monitor%' or table_name = 'workspace_telegram_members')
         order by table_name, column_name`,
        [schema],
      );
    const schema = `${orm!.config.get('schema')}_migration`;
    const migrate = async (direction: 'up' | 'down') => {
      const migrations = [
        Migration20261230130000,
        Migration20261230140000,
        Migration20261231120000,
      ].map((Migration) => new Migration(orm!.driver, orm!.config));
      // The latest migration is the first to be reverted.
      if (direction === 'down') migrations.reverse();
      for (const migration of migrations) await migration[direction]();
      await orm!.em.fork().transactional(async (tx) => {
        await tx
          .getConnection()
          .execute(
            `set local search_path to "${schema}"`,
            [],
            'run',
            tx.getTransactionContext(),
          );
        for (const query of migrations.flatMap((migration) => migration.getQueries())) {
          await tx
            .getConnection()
            .execute(String(query), [], 'run', tx.getTransactionContext());
        }
      });
    };
    await connection.execute(`create schema "${schema}"`);
    try {
      await migrate('up');
      const migrated = await describeTables(schema);
      assert.equal(migrated.length, 38);
      assert.deepEqual(migrated, await describeTables(orm!.config.get('schema')!));
      await migrate('down');
      assert.deepEqual(await describeTables(schema), []);
    } finally {
      await connection.execute(`drop schema "${schema}" cascade`);
    }
  });
});
