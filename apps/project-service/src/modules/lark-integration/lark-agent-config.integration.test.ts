import { PayloadValidationPipe } from '@app/common';
import {
  DEFAULT_AGENT_CONFIG,
  type LarkAgentConfig,
} from '@app/common/lark-agent/agent-config';
import { MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- Nest decorators require reflect metadata.
import 'reflect-metadata';
import { UpdateLarkAgentConfigDto } from './dto/update-lark-agent-config.dto';
import { LarkAgentConfigService } from './lark-agent-config.service';
import { LarkAgentService } from './lark-agent.service';
import { LarkCommandService } from './lark-command.service';
import {
  Issue,
  IssueAssignmentOutbox,
  LarkCommandReceipt,
  Member,
  Team,
  Workspace,
  WorkspaceLarkAgentConfig,
  WorkspaceLarkIntegration,
  WorkspaceLarkMember,
  WorkspaceMember,
} from '../../data-access';
import { ALL_ENTITIES } from '../../data-access/all.entity';
import { Migration20261230150000 } from '../../database/migrations/Migration20261230150000';
import { IssuesService } from '../issues/issues.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

const ROLES = { owner: 'Owner', admin: 'Admin', member: 'Member' } as const;
const config = (overrides: Partial<LarkAgentConfig> = {}): LarkAgentConfig => ({
  ...DEFAULT_AGENT_CONFIG,
  ...overrides,
});

describe('Lark agent settings', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  let schema: string;

  before(async () => {
    process.env.JWT_SECRET = 'lark-agent-config-test-secret';
    const databaseUrl = process.env.ISSUE_PERSISTENCE_TEST_DATABASE_URL;
    if (!databaseUrl) throw new Error('ISSUE_PERSISTENCE_TEST_DATABASE_URL is required');
    const connection = new URL(databaseUrl);
    if (
      !['127.0.0.1', 'localhost'].includes(connection.hostname) ||
      connection.pathname !== '/circle_test'
    ) {
      throw new Error('These tests only run against the local circle_test database');
    }
    schema = `lark_config_test_${randomUUID().replaceAll('-', '')}`;
    orm = await MikroORM.init<PostgreSqlDriver>({
      driver: PostgreSqlDriver,
      host: connection.hostname,
      port: Number(connection.port || 5432),
      dbName: 'circle_test',
      user: decodeURIComponent(connection.username),
      password: decodeURIComponent(connection.password),
      entities: ALL_ENTITIES,
      schema,
      allowGlobalContext: true,
      debug: false,
    });
    await orm.schema.create();
    const em = orm.em.fork();
    em.persist([
      ...[...Object.keys(ROLES), 'stranger'].map(
        (id) => new Member({ id, email: `${id}@example.test`, name: id }),
      ),
      ...['one', 'two'].flatMap((id) => [
        new Workspace({
          id,
          name: id,
          slug: `${id}-slug`,
          ownerId: 'owner',
          inviteCode: id,
        }),
        new Team({ id: id.toUpperCase(), name: id, icon: 'circle', workspaceId: id }),
        new WorkspaceLarkIntegration({
          id,
          workspaceId: id,
          appId: 'cli_test',
          appSecretCiphertext: 'unused',
          domain: 'https://open.larksuite.com',
          groupChatId: `oc_${id}`,
          enabled: true,
          agentEnabled: true,
          defaultTeamId: id.toUpperCase(),
        }),
        new WorkspaceLarkMember({
          id: `${id}-lark-owner`,
          workspaceId: id,
          memberId: 'owner',
          openId: 'ou_owner',
        }),
        ...Object.entries(ROLES).map(
          ([memberId, role]) =>
            new WorkspaceMember({
              id: `${id}-${memberId}`,
              workspaceId: id,
              // The admin only manages the first workspace.
              memberId,
              role: id === 'two' && memberId === 'admin' ? 'Member' : role,
            }),
        ),
      ]),
    ]);
    await em.flush();
  });

  beforeEach(async () => {
    await orm!.em.fork().nativeDelete(WorkspaceLarkAgentConfig, {});
    await setAgent(true);
  });

  after(async () => {
    if (!orm) return;
    await orm.em.getConnection().execute(`drop schema if exists "${schema}" cascade`);
    await orm.close(true);
  });

  const service = () => new LarkAgentConfigService(orm!.em.fork());
  const save = (overrides: Partial<LarkAgentConfig>, workspaceId = 'one') =>
    service().update(workspaceId, 'owner', config(overrides));
  const setAgent = (agentEnabled: boolean) =>
    orm!.em
      .fork()
      .nativeUpdate(WorkspaceLarkIntegration, { workspaceId: 'one' }, { agentEnabled });
  const status = (expected: number) => (error: { getStatus?: () => number }) =>
    error.getStatus?.() === expected;

  function execute(overrides: Partial<Parameters<LarkCommandService['execute']>[0]>) {
    const em = orm!.em.fork({ useContext: true });
    const issues = new IssuesService(em, new WorkspacesService(em));
    return new LarkCommandService(em, issues).execute({
      workspaceId: 'one',
      groupChatId: 'oc_one',
      messageId: randomUUID(),
      senderOpenId: 'ou_owner',
      action: 'create',
      title: 'Lỗi A',
      ...overrides,
    });
  }

  it('gives the defaults and the catalog before anything is saved', async () => {
    const {
      config: saved,
      tools,
      baseInstructions,
    } = await service().get('one', 'owner');
    assert.deepEqual(saved, DEFAULT_AGENT_CONFIG);
    assert.match(baseInstructions, /^Cách làm việc:/);
    const byKey = new Map(tools.map((tool) => [tool.key, tool]));
    assert.deepEqual(byKey.get('issue_delete')?.choices, ['confirm', 'deny']);
    assert.deepEqual(byKey.get('team_manage_member:add')?.choices, ['confirm', 'deny']);
    assert.ok(byKey.get('issue_create')?.fields.includes('dueDate'));
  });

  it('is only for the owner and admins of that workspace', async () => {
    await service().update('one', 'admin', config({ instructions: 'Xưng em' }));
    assert.equal(
      (await service().get('one-slug', 'admin')).config.instructions,
      'Xưng em',
    );
    for (const [workspaceId, actorId] of [
      ['one', 'member'],
      ['one', 'stranger'],
      ['two', 'admin'],
      ['none', 'owner'],
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one case at a time reads better on failure
      await assert.rejects(service().get(workspaceId, actorId), status(404));
      // oxlint-disable-next-line no-await-in-loop -- as above
      await assert.rejects(
        service().update(workspaceId, actorId, config({ instructions: 'x' })),
        status(404),
      );
    }
    assert.equal((await service().get('two', 'owner')).config.instructions, '');
  });

  it('saves everything, again and again, and drops what is already the default', async () => {
    const full: Partial<LarkAgentConfig> = {
      instructions: ' Xưng em ',
      rules: [{ id: 'r1', text: 'Ngắn gọn', enabled: false }],
      topic: { enabled: true, scope: 'Công việc', refusal: 'Mình chỉ hỗ trợ công việc.' },
      toolAccess: {
        issue_delete: 'deny',
        issue_update: 'confirm',
        issue_create: 'allow',
      },
      requiredFields: { issue_create: ['dueDate', 'dueDate'], project_create: [] },
      followUps: [
        { id: 'f1', tool: 'issue_create', instruction: 'Bình luận', enabled: true },
      ],
    };
    await save({ instructions: 'cũ' });
    await save(full);
    assert.deepEqual((await service().get('one', 'owner')).config, {
      ...full,
      instructions: 'Xưng em',
      toolAccess: { issue_delete: 'deny', issue_update: 'confirm' },
      requiredFields: { issue_create: ['dueDate'] },
    });
    assert.equal(await orm!.em.fork().count(WorkspaceLarkAgentConfig), 1);
  });

  it('refuses to loosen the access of the code, and unknown names', async () => {
    const followUp = { id: 'f', instruction: 'x', enabled: true };
    const refused: Partial<LarkAgentConfig>[] = [
      { toolAccess: { issue_delete: 'allow' } },
      { toolAccess: { project_set_members: 'allow' } },
      { toolAccess: { 'team_manage_member:remove': 'allow' } },
      { toolAccess: { issue_list: 'confirm' } },
      { toolAccess: { workspace_delete: 'deny' } },
      { toolAccess: { constructor: 'deny' } as unknown as LarkAgentConfig['toolAccess'] },
      { requiredFields: { issue_create: ['rank'] } },
      { requiredFields: { issue_update: ['dueDate'] } },
      { followUps: [{ ...followUp, tool: 'issue_list' }] },
      { followUps: [{ ...followUp, tool: 'nothing' }] },
    ];
    for (const overrides of refused) {
      // oxlint-disable-next-line no-await-in-loop -- one case at a time reads better on failure
      await assert.rejects(save(overrides), status(400), JSON.stringify(overrides));
    }
    assert.equal(await orm!.em.fork().count(WorkspaceLarkAgentConfig), 0);
  });

  it('checks the shape and the limits of a request', async () => {
    const errors = async (overrides: object) =>
      (
        await validate(
          plainToInstance(UpdateLarkAgentConfigDto, { ...config(), ...overrides }),
        )
      ).length;
    const rule = { id: 'r1', text: 'x', enabled: true };
    assert.equal(await errors({}), 0);
    assert.equal(await errors({ rules: [rule] }), 0);
    for (const overrides of [
      { instructions: 'x'.repeat(4_001) },
      { instructions: undefined },
      { rules: [{ ...rule, text: ' ' }] },
      { rules: [rule, rule] },
      { rules: Array.from({ length: 31 }, (_, id) => ({ ...rule, id: `${id}` })) },
      { topic: { enabled: true, scope: ' ', refusal: 'x' } },
      { topic: { enabled: true, scope: 'x', refusal: '' } },
      { topic: { enabled: false, scope: 5, refusal: '' } },
      { topic: undefined },
      { toolAccess: 'deny' },
      { toolAccess: [] },
      { followUps: [{ id: 'f', tool: 'issue_create', instruction: '', enabled: true }] },
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one case at a time reads better on failure
      assert.ok(await errors(overrides), JSON.stringify(overrides));
    }
  });

  it('passes a full request through the validation of the API unchanged', async () => {
    const full = config({
      rules: [{ id: 'r1', text: 'x', enabled: true }],
      topic: { enabled: true, scope: 'a', refusal: 'b' },
      toolAccess: { 'team_manage_member:add': 'deny' },
      requiredFields: { issue_create: ['dueDate'] },
      followUps: [{ id: 'f', tool: 'issue_create', instruction: 'x', enabled: false }],
    });
    const received = await new PayloadValidationPipe().transform(full, {
      type: 'body',
      metatype: UpdateLarkAgentConfigDto,
    });
    assert.deepEqual(JSON.parse(JSON.stringify(received)), full);
  });

  it('gives each turn of the agent the settings of its own workspace', async () => {
    const begin = (id: string) =>
      new LarkAgentService(orm!.em.fork({ useContext: true })).beginTurn({
        workspaceId: id,
        groupChatId: `oc_${id}`,
        messageId: randomUUID(),
        senderOpenId: 'ou_owner',
        dailyLimit: 1000,
      });
    await save({ instructions: 'Của một' });
    const [one, two] = await Promise.all([begin('one'), begin('two')]);
    assert.equal(JSON.parse(one.agentConfigJson!).instructions, 'Của một');
    assert.deepEqual(JSON.parse(two.agentConfigJson!), DEFAULT_AGENT_CONFIG);
  });

  it('does not send failed assignment messages again', async () => {
    const em = orm!.em.fork();
    em.persist(
      new IssueAssignmentOutbox({
        id: randomUUID(),
        workspaceId: 'one',
        issueIdentifier: 'ONE-1',
        issueTitle: 'Có thông báo lỗi',
        assigneeId: 'owner',
        actorId: 'owner',
        status: 'failed',
      }),
    );
    await em.flush();
    await save({ instructions: 'x' });
    assert.equal(
      await orm!.em.fork().count(IssueAssignmentOutbox, { status: 'failed' }),
      1,
    );
  });

  describe('typed commands', () => {
    it('refuses to create when that is turned off, and leaves the message free', async () => {
      await save({ toolAccess: { issue_create: 'deny' } });
      const title = 'Bị cấm tạo';
      const messageId = randomUUID();
      const result = await execute({ title, messageId });
      assert.equal(result.errorCode, 'blocked_by_policy');
      const em = orm!.em.fork();
      assert.equal(await em.count(Issue, { title }), 0);
      assert.equal(await em.count(LarkCommandReceipt, { messageId }), 0);
    });

    it('refuses to assign when updates are turned off', async () => {
      const { issueIdentifier } = await execute({ title: 'Bị cấm giao' });
      await save({ toolAccess: { issue_update: 'deny' } });
      const result = await execute({
        action: 'assign',
        issueIdentifier,
        assigneeOpenId: 'ou_owner',
      });
      assert.equal(result.errorCode, 'blocked_by_policy');
      const issue = await orm!.em
        .fork()
        .findOneOrFail(Issue, { identifier: issueIdentifier });
      assert.ok(!issue.assigneeId);
    });

    it('needs the required fields, and accepts the ones a command can give', async () => {
      await save({ requiredFields: { issue_create: ['dueDate'] } });
      const title = 'Thiếu hạn';
      assert.equal((await execute({ title })).errorCode, 'missing_required_fields');
      assert.equal(await orm!.em.fork().count(Issue, { title }), 0);

      await save({ requiredFields: { issue_create: ['assigneeId', 'description'] } });
      assert.equal((await execute({})).errorCode, 'missing_required_fields');
      const complete = { assigneeOpenId: 'ou_owner', description: 'Bước 1' };
      assert.equal((await execute(complete)).status, 'ok');
    });

    it('runs a command that only needs confirmation, and all while the agent is off', async () => {
      await save({ toolAccess: { issue_create: 'confirm' } });
      assert.equal((await execute({})).status, 'ok');
      await save({ toolAccess: { issue_create: 'deny' } });
      await setAgent(false);
      assert.equal((await execute({})).status, 'ok');
    });
  });

  it('migrates up, down and up again to what the entity expects', async () => {
    const name = `${schema}_migration`;
    const connection = orm!.em.getConnection();
    const run = async (direction: 'up' | 'down') => {
      const migration = new Migration20261230150000(orm!.em.getDriver(), orm!.config);
      await migration[direction]();
      for (const query of migration.getQueries()) {
        // oxlint-disable-next-line no-await-in-loop -- statements run in order
        await connection.execute(
          String(query).replace('"workspace_lark_agent_configs"', `"${name}"."configs"`),
        );
      }
    };
    await connection.execute(`create schema "${name}"`);
    try {
      await run('up');
      await run('down');
      await run('up');
      const columns = (table: string, tableSchema: string) =>
        connection.execute(
          `select column_name, data_type, is_nullable from information_schema.columns
           where table_schema = ? and table_name = ? order by column_name`,
          [tableSchema, table],
        );
      assert.deepEqual(
        await columns('configs', name),
        await columns('workspace_lark_agent_configs', schema),
      );
    } finally {
      await connection.execute(`drop schema if exists "${name}" cascade`);
    }
  });
});
