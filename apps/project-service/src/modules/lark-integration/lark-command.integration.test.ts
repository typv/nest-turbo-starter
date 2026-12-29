import { MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- Nest decorators require reflect metadata.
import 'reflect-metadata';
import { LarkAgentService } from './lark-agent.service';
import { LarkCommandService } from './lark-command.service';
import {
  Issue,
  IssueAssignmentOutbox,
  LarkCommandReceipt,
  Member,
  Team,
  Workspace,
  WorkspaceLarkIntegration,
  WorkspaceLarkMember,
  WorkspaceMember,
} from '../../data-access';
import { ALL_ENTITIES } from '../../data-access/all.entity';
import { verifyAgentToken } from '../auth/agent-token';
import { IssuesService } from '../issues/issues.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

const MEMBERS = ['tuan', 'khoi', 'unlinked'];

describe('Lark commands', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  let schema: string;

  before(async () => {
    const databaseUrl = process.env.ISSUE_PERSISTENCE_TEST_DATABASE_URL;
    if (!databaseUrl) throw new Error('ISSUE_PERSISTENCE_TEST_DATABASE_URL is required');
    const connection = new URL(databaseUrl);
    if (
      !['127.0.0.1', 'localhost'].includes(connection.hostname) ||
      connection.pathname !== '/circle_test'
    ) {
      throw new Error(
        'Lark command tests only run against the local circle_test database',
      );
    }
    schema = `lark_test_${randomUUID().replaceAll('-', '')}`;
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
      ...MEMBERS.map((id) => new Member({ id, email: `${id}@example.test`, name: id })),
      ...['one', 'two'].flatMap((id) => [
        new Workspace({ id, name: id, slug: id, ownerId: 'tuan', inviteCode: id }),
        new WorkspaceMember({
          id: `${id}-tuan`,
          workspaceId: id,
          memberId: 'tuan',
          role: 'Owner',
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
          defaultTeamId: id === 'one' ? 'ONE' : null,
        }),
        new WorkspaceLarkMember({
          id: `${id}-lark-tuan`,
          workspaceId: id,
          memberId: 'tuan',
          openId: 'ou_tuan',
        }),
      ]),
      new WorkspaceMember({
        id: 'one-khoi',
        workspaceId: 'one',
        memberId: 'khoi',
        role: 'Member',
      }),
      new WorkspaceLarkMember({
        id: 'one-lark-khoi',
        workspaceId: 'one',
        memberId: 'khoi',
        openId: 'ou_khoi',
      }),
    ]);
    await em.flush();
  });

  after(async () => {
    if (!orm) return;
    await orm.em.getConnection().execute(`drop schema if exists "${schema}" cascade`);
    await orm.close(true);
  });

  function execute(overrides: Partial<Parameters<LarkCommandService['execute']>[0]>) {
    const em = orm!.em.fork({ useContext: true });
    const issues = new IssuesService(em, new WorkspacesService(em));
    return new LarkCommandService(em, issues).execute({
      workspaceId: 'one',
      groupChatId: 'oc_one',
      messageId: randomUUID(),
      senderOpenId: 'ou_tuan',
      action: 'create',
      title: 'Lỗi A',
      ...overrides,
    });
  }

  it('creates an issue as the sender, without a second Lark message', async () => {
    const result = await execute({ assigneeOpenId: 'ou_khoi', description: 'Bước 1' });
    assert.equal(result.status, 'ok');
    assert.equal(result.assigneeOpenId, 'ou_khoi');
    assert.match(result.issueUrl!, /\/one\/issue\/ONE-\d+$/);

    const em = orm!.em.fork();
    const issue = await em.findOneOrFail(Issue, { identifier: result.issueIdentifier });
    assert.equal(issue.creatorId, 'tuan');
    assert.equal(issue.assigneeId, 'khoi');
    assert.equal(issue.teamId, 'ONE');
    assert.equal(issue.description, 'Bước 1');
    assert.equal(await em.count(IssueAssignmentOutbox), 0);
  });

  it('runs a redelivered message only once, even at the same moment', async () => {
    const messageId = randomUUID();
    const title = 'Giao hai lần';
    const results = await Promise.all([
      execute({ messageId, title }),
      execute({ messageId, title }),
    ]);
    assert.deepEqual(results.map((result) => result.status).toSorted(), [
      'duplicate',
      'ok',
    ]);
    assert.equal((await execute({ messageId, title })).status, 'duplicate');
    assert.equal(await orm!.em.fork().count(Issue, { title }), 1);
  });

  it('reassigns an issue and says when nothing changes', async () => {
    const { issueIdentifier } = await execute({ title: 'Giao lại' });
    const assign = {
      action: 'assign' as const,
      issueIdentifier: issueIdentifier!.toLowerCase(),
      assigneeOpenId: 'ou_khoi',
    };
    assert.equal((await execute(assign)).status, 'ok');
    const issue = await orm!.em
      .fork()
      .findOneOrFail(Issue, { identifier: issueIdentifier });
    assert.equal(issue.assigneeId, 'khoi');
    assert.equal((await execute(assign)).errorCode, 'already_assigned');
  });

  it('refuses people who are not linked and creates nothing', async () => {
    const title = 'Không được tạo';
    const messageId = randomUUID();
    const sender = await execute({ title, messageId, senderOpenId: 'ou_stranger' });
    const assignee = await execute({ title, assigneeOpenId: 'ou_stranger' });
    assert.equal(sender.errorCode, 'sender_not_linked');
    assert.equal(assignee.errorCode, 'assignee_not_linked');
    const em = orm!.em.fork();
    assert.equal(await em.count(Issue, { title }), 0);
    assert.equal(await em.count(LarkCommandReceipt, { messageId }), 0);
  });

  it('refuses a linked sender who has left the workspace', async () => {
    const em = orm!.em.fork();
    await em.nativeDelete(WorkspaceMember, { id: 'one-khoi' });
    try {
      const result = await execute({ senderOpenId: 'ou_khoi', title: 'Đã rời' });
      assert.equal(result.errorCode, 'not_allowed');
    } finally {
      em.persist(
        new WorkspaceMember({
          id: 'one-khoi',
          workspaceId: 'one',
          memberId: 'khoi',
          role: 'Member',
        }),
      );
      await em.flush();
    }
  });

  it("does not reach another workspace's issues or group", async () => {
    const { issueIdentifier } = await execute({ title: 'Của workspace một' });
    const fromOtherGroup = await execute({
      workspaceId: 'two',
      groupChatId: 'oc_two',
      action: 'assign',
      issueIdentifier,
      assigneeOpenId: 'ou_tuan',
    });
    assert.equal(fromOtherGroup.errorCode, 'issue_not_found');
    const wrongGroup = await execute({ groupChatId: 'oc_two' });
    assert.equal(wrongGroup.errorCode, 'integration_unavailable');
  });

  it('needs a default team and a usable title', async () => {
    const noTeam = await execute({ workspaceId: 'two', groupChatId: 'oc_two' });
    assert.equal(noTeam.errorCode, 'default_team_missing');
    assert.equal((await execute({ title: 'x'.repeat(256) })).errorCode, 'invalid_title');
  });

  describe('agent turns', () => {
    const begin = (
      overrides: Partial<Parameters<LarkAgentService['beginTurn']>[0]> = {},
    ) =>
      new LarkAgentService(orm!.em.fork({ useContext: true })).beginTurn({
        workspaceId: 'one',
        groupChatId: 'oc_one',
        messageId: randomUUID(),
        senderOpenId: 'ou_tuan',
        dailyLimit: 1000,
        ...overrides,
      });
    const setAgent = (agentEnabled: boolean) =>
      orm!.em
        .fork()
        .nativeUpdate(WorkspaceLarkIntegration, { workspaceId: 'one' }, { agentEnabled });

    before(() => {
      process.env.JWT_SECRET = 'lark-agent-test-secret';
    });

    it('is off by default and leaves the message free to run as a command', async () => {
      const messageId = randomUUID();
      const refused = await begin({ messageId });
      assert.deepEqual(refused, { status: 'rejected', errorCode: 'agent_disabled' });
      assert.equal((await execute({ messageId, title: 'Lệnh thường' })).status, 'ok');
    });

    it('gives the sender a token for the workspace of the group only', async () => {
      await setAgent(true);
      const turn = await begin({ senderOpenId: 'ou_khoi' });
      assert.equal(turn.status, 'ok');
      assert.equal(turn.memberName, 'khoi');
      assert.equal(turn.defaultTeamId, 'ONE');
      assert.match(turn.workspaceUrl!, /\/one$/);
      assert.deepEqual(verifyAgentToken(turn.accessToken!), {
        memberId: 'khoi',
        workspaceId: 'one',
      });
      assert.deepEqual(
        turn.members!.map((member) => [member.memberId, member.openId]).toSorted(),
        [
          ['khoi', 'ou_khoi'],
          ['tuan', 'ou_tuan'],
        ],
      );
    });

    it('starts a redelivered message once, even at the same moment', async () => {
      const messageId = randomUUID();
      const turns = await Promise.all([begin({ messageId }), begin({ messageId })]);
      assert.deepEqual(turns.map((turn) => turn.status).toSorted(), ['duplicate', 'ok']);
    });

    it('refuses other groups, unknown senders and a used-up day', async () => {
      const code = async (overrides: Parameters<typeof begin>[0]) =>
        (await begin(overrides)).errorCode;
      assert.equal(await code({ groupChatId: 'oc_two' }), 'integration_unavailable');
      assert.equal(await code({ senderOpenId: 'ou_stranger' }), 'sender_not_linked');
      assert.equal(await code({ dailyLimit: 1 }), 'agent_daily_limit');
    });

    it('refuses a linked sender who has left the workspace', async () => {
      const em = orm!.em.fork();
      await em.nativeDelete(WorkspaceMember, { id: 'one-khoi' });
      const turn = await begin({ senderOpenId: 'ou_khoi' });
      assert.equal(turn.errorCode, 'not_allowed');
      const remaining = await begin();
      assert.deepEqual(
        remaining.members!.map((member) => member.memberId),
        ['tuan'],
      );
    });
  });
});
