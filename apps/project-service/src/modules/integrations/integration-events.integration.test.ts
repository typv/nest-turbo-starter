import { MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { publishIntegrationEvent } from './integration-event-publisher';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from './integration-test-database';
import {
  seedIntegrationFixtures,
  telegramSubscription,
} from './integration-test-fixtures';
import {
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationSubscription,
  Issue,
  Project,
} from '../../data-access';
import { IssuesService } from '../issues/issues.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

describe('Integration events are published with activities', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;

  const db = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm;
  };
  const issuesService = () => {
    const em = db().em.fork();
    return new IssuesService(em, new WorkspacesService(em));
  };
  const counts = async () => {
    const em = db().em.fork();
    return {
      events: await em.find(IntegrationEvent, {}, { orderBy: { createdAt: 'ASC' } }),
      deliveries: await em.find(IntegrationDelivery, {}),
    };
  };
  const addSubscriptions = async (...subscriptions: IntegrationSubscription[]) => {
    const em = db().em.fork();
    em.persist(subscriptions);
    await em.flush();
    return subscriptions;
  };
  const setStatus = (identifier: string, statusId: string, correlationId?: string) =>
    issuesService().update(identifier, { statusId } as never, 'member-owner', {
      correlationId,
    });

  before(async () => {
    orm = await createIntegrationTestOrm();
    await seedIntegrationFixtures(orm.em.fork());
  });

  beforeEach(async () => {
    const em = db().em.fork();
    await em.nativeDelete(IntegrationDelivery, {});
    await em.nativeDelete(IntegrationEvent, {});
    await em.nativeDelete(IntegrationSubscription, {});
    await em.nativeUpdate(Issue, { identifier: 'A-1' }, { statusId: 'status-todo-a' });
    await em.nativeUpdate(Issue, { identifier: 'B-1' }, { statusId: 'status-todo-b' });
  });

  after(async () => {
    await dropIntegrationTestOrm(orm);
  });

  it('writes nothing when the project has no subscription', async () => {
    await setStatus('A-1', 'status-done-a');
    const { events, deliveries } = await counts();
    assert.equal(events.length, 0);
    assert.equal(deliveries.length, 0);
  });

  it('queues one event and one delivery per matching subscription', async () => {
    const [first, second] = await addSubscriptions(
      telegramSubscription('a'),
      telegramSubscription('a', { destinationId: '-1009', destinationName: 'Second' }),
    );
    await setStatus('A-1', 'status-done-a');

    const { events, deliveries } = await counts();
    assert.equal(events.length, 1);
    assert.equal(events[0].eventType, 'issue.status_changed');
    assert.equal(events[0].workspaceId, 'workspace-a');
    assert.deepEqual(events[0].payload, {
      projectName: 'Project A',
      actorName: 'Owner Name',
      summary: 'changed status to Done',
      issueIdentifier: 'A-1',
      issueTitle: 'Issue in project a',
      path: '/ws-a/issue/A-1',
    });
    assert.deepEqual(
      deliveries.map((delivery) => delivery.subscriptionId).sort(),
      [first.id, second.id].sort(),
    );
    assert.ok(deliveries.every((delivery) => delivery.status === 'pending'));
  });

  it('respects event filters and subscription status', async () => {
    await addSubscriptions(
      telegramSubscription('a', { eventFilter: ['issue.commented'] }),
      telegramSubscription('a', { destinationId: '-1008', status: 'disabled' }),
      telegramSubscription('a', { destinationId: '-1007', status: 'needs_config' }),
    );
    await setStatus('A-1', 'status-done-a');
    const { events } = await counts();
    assert.equal(events.length, 0);
  });

  it('never delivers one project activity to another project or workspace', async () => {
    const [subscriptionB] = await addSubscriptions(telegramSubscription('b'));
    // A subscription row that claims workspace B but points at project A must not leak.
    await addSubscriptions(
      telegramSubscription('a', { workspaceId: 'workspace-b', destinationId: '-1006' }),
    );
    await setStatus('A-1', 'status-done-a');
    let state = await counts();
    assert.equal(state.deliveries.length, 0);

    await setStatus('B-1', 'status-done-b');
    state = await counts();
    assert.equal(state.deliveries.length, 1);
    assert.equal(state.deliveries[0].subscriptionId, subscriptionB.id);
  });

  it('skips issues that are not in a project', async () => {
    await addSubscriptions(telegramSubscription('a'));
    await setStatus('A-2', 'status-done-a');
    const { events } = await counts();
    assert.equal(events.length, 0);
  });

  it('publishes comments and carries the bulk correlation id', async () => {
    await addSubscriptions(telegramSubscription('a'));
    await issuesService().addComment(
      'A-1',
      { textContent: 'Looks <good>' } as never,
      'member-owner',
    );
    const correlationId = randomUUID();
    await setStatus('A-1', 'status-done-a', correlationId);

    const { events, deliveries } = await counts();
    assert.deepEqual(
      events.map((event) => event.eventType),
      ['issue.commented', 'issue.status_changed'],
    );
    assert.ok('summary' in events[0].payload);
    assert.equal(events[0].payload.summary, 'commented: Looks <good>');
    assert.equal(events[1].correlationId, correlationId);
    assert.ok(deliveries.some((delivery) => delivery.correlationId === correlationId));
  });

  it('commits nothing when the surrounding transaction rolls back', async () => {
    await addSubscriptions(telegramSubscription('a'));
    await assert.rejects(
      db()
        .em.fork()
        .transactional(async (em) => {
          await publishIntegrationEvent(em, {
            projectId: 'project-a',
            eventType: 'issue.created',
            actorId: 'member-owner',
            summary: 'created this issue',
            issue: { identifier: 'A-1', title: 'Issue in project a' },
          });
          await em.flush();
          throw new Error('rollback');
        }),
      /rollback/,
    );
    const { events, deliveries } = await counts();
    assert.equal(events.length, 0);
    assert.equal(deliveries.length, 0);
  });
  it('does not flush pending activity changes before the caller commits', async () => {
    await addSubscriptions(telegramSubscription('a'));
    const em = db().em.fork();
    const project = await em.findOneOrFail(Project, { id: 'project-a' });
    project.name = 'Renamed before publish';
    em.persist(project);
    await publishIntegrationEvent(em, {
      projectId: 'project-a',
      eventType: 'project.health_update',
      actorId: 'member-owner',
      summary: 'posted a project update',
    });
    const committed = await db().em.fork().findOneOrFail(Project, { id: 'project-a' });
    assert.equal(committed.name, 'Project A');
    assert.equal((await counts()).events.length, 0);
  });

  it('rejects a second delivery for the same event and subscription', async () => {
    const [subscription] = await addSubscriptions(telegramSubscription('a'));
    const em = db().em.fork();
    await publishIntegrationEvent(em, {
      projectId: 'project-a',
      eventType: 'issue.created',
      actorId: 'member-owner',
      summary: 'created this issue',
      issue: { identifier: 'A-1', title: 'Issue in project a' },
    });
    await em.flush();
    const [delivery] = await db().em.fork().find(IntegrationDelivery, {});
    const duplicate = db().em.fork();
    duplicate.persist(
      new IntegrationDelivery({
        eventId: delivery.eventId,
        subscriptionId: subscription.id,
        channel: 'telegram',
      }),
    );
    await assert.rejects(duplicate.flush(), /unique|duplicate/i);
    assert.equal((await counts()).deliveries.length, 1);
  });
});
