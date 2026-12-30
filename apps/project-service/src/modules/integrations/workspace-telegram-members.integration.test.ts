import { MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { UpdateTelegramMembersDto } from './dto/update-telegram-members.dto';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from './integration-test-database';
import { seedIntegrationFixtures } from './integration-test-fixtures';
import { WorkspaceTelegramMembersService } from './workspace-telegram-members.service';
import { Member, WorkspaceMember, WorkspaceTelegramMember } from '../../data-access';
import { WorkspacesService } from '../workspaces/workspaces.service';

const OWNER = 'member-owner';

describe('Telegram usernames', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const fork = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm.em.fork();
  };
  const service = () => {
    const em = fork();
    return new WorkspaceTelegramMembersService(em, new WorkspacesService(em));
  };
  const save = (members: Record<string, string>, workspace = 'ws-a', actorId = OWNER) =>
    service().update(
      workspace,
      {
        members: Object.entries(members).map(([memberId, username]) => ({
          memberId,
          username,
        })),
      },
      actorId,
    );
  const usernames = async (workspace = 'ws-a') =>
    (await service().list(workspace, OWNER)).members.map(({ id, username }) => [
      id,
      username,
    ]);

  before(async () => {
    orm = await createIntegrationTestOrm();
    const em = fork();
    await seedIntegrationFixtures(em);
    for (const id of ['an', 'binh']) {
      em.persist([
        new Member({ id, email: `${id}@example.test`, name: id }),
        new WorkspaceMember({
          id: `wm-${id}`,
          workspaceId: 'workspace-a',
          memberId: id,
          role: 'Member',
        }),
      ]);
    }
    await em.flush();
  });
  after(() => dropIntegrationTestOrm(orm));
  beforeEach(() => fork().nativeDelete(WorkspaceTelegramMember, {}));

  it('sets, changes and clears the listed members only', async () => {
    await save({ an: 'an_nguyen', binh: 'binh_tran' });
    await save({ an: 'an_new' });
    assert.deepEqual(await usernames(), [
      ['an', 'an_new'],
      ['binh', 'binh_tran'],
      [OWNER, ''],
    ]);
    await save({ an: 'binh_tran', binh: 'an_new' });
    await save({ binh: '' });
    assert.deepEqual(await usernames(), [
      ['an', 'binh_tran'],
      ['binh', ''],
      [OWNER, ''],
    ]);
    assert.deepEqual(await usernames('ws-b'), [[OWNER, '']]);
  });

  it('gives a username to one member, whatever its case', async () => {
    await save({ an: 'an_nguyen' });
    await assert.rejects(save({ binh: 'AN_nguyen' }), { status: 400 });
    await assert.rejects(save({ an: 'same_name', binh: 'Same_Name' }), { status: 400 });
    assert.deepEqual(await usernames(), [
      ['an', 'an_nguyen'],
      ['binh', ''],
      [OWNER, ''],
    ]);
    await save({ [OWNER]: 'an_nguyen' }, 'ws-b');
  });

  it('is for admins, about members of their workspace', async () => {
    await assert.rejects(service().list('ws-a', 'an'), { status: 403 });
    await assert.rejects(save({ an: 'an_nguyen' }, 'ws-a', 'an'), { status: 403 });
    await assert.rejects(save({ an: 'an_nguyen' }, 'ws-b'), { status: 400 });
  });

  it('accepts what people copy from Telegram', async () => {
    const parse = async (username: unknown) => {
      const dto = plainToInstance(UpdateTelegramMembersDto, {
        members: [{ memberId: 'an', username }],
      });
      return (await validate(dto)).length === 0 ? dto.members[0].username : null;
    };
    assert.equal(await parse(' @an_nguyen '), 'an_nguyen');
    assert.equal(await parse('An12'), 'An12');
    assert.equal(await parse(''), '');
    for (const bad of [
      'abc',
      '1abcd',
      'an nguyen',
      'a<b>cd',
      '@@name',
      'x'.repeat(33),
      5,
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- each value is checked independently
      assert.equal(await parse(bad), null, String(bad));
    }
  });
});
