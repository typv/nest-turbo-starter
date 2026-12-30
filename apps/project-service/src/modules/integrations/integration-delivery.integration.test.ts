import { MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- entity decorators require reflect metadata.
import 'reflect-metadata';
import { IntegrationDeliveryService } from './integration-delivery.service';
import {
  findTargetRecipients,
  publishIntegrationEvent,
  publishTargetEvent,
} from './integration-event-publisher';
import { IntegrationLinkCodeService } from './integration-link-code.service';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from './integration-test-database';
import {
  larkIntegration,
  larkSubscription,
  seedIntegrationFixtures,
  telegramSubscription,
} from './integration-test-fixtures';
import {
  IntegrationChannel,
  IntegrationDelivery,
  IntegrationEvent,
  IntegrationLinkCode,
  IntegrationSubscription,
  TargetNotificationConfig,
  WorkspaceLarkIntegration,
} from '../../data-access';

const WORKER = 'worker-1';

describe('Integration delivery contract', () => {
  let orm: MikroORM<PostgreSqlDriver> | undefined;
  const db = () => {
    if (!orm) throw new Error('Test database is not initialized');
    return orm;
  };
  const deliveries = () => new IntegrationDeliveryService(db().em.fork());
  const linkCodes = () => new IntegrationLinkCodeService(db().em.fork());
  const claim = (
    workerId = WORKER,
    channel: IntegrationChannel = 'telegram',
    limit = 10,
  ) =>
    deliveries()
      .claim({ channel, workerId, limit, leaseSeconds: 60 })
      .then((response) => response.bundles ?? []);

  const subscribe = async (...subscriptions: IntegrationSubscription[]) => {
    const em = db().em.fork();
    em.persist(subscriptions);
    await em.flush();
    return subscriptions;
  };
  const publish = async (
    summary: string,
    correlationId?: string,
    projectId = 'project-a',
  ) => {
    const em = db().em.fork();
    await publishIntegrationEvent(em, {
      projectId,
      eventType: 'issue.status_changed',
      actorId: 'member-owner',
      summary,
      issue: { identifier: 'A-1', title: 'Issue in project a' },
      correlationId,
    });
    await em.flush();
  };
  const enableLark = (...keys: ('a' | 'b')[]) =>
    db()
      .em.fork()
      .persist(keys.map((key) => larkIntegration(key)))
      .flush();
  const workspaceTelegram = (key: 'a' | 'b') =>
    telegramSubscription(key, {
      scopeType: 'workspace',
      scopeId: `workspace-${key}`,
      eventFilter: ['target.progress'],
    });
  const publishProgress = async (key: 'a' | 'b' = 'a') => {
    const em = db().em.fork();
    const workspaceId = `workspace-${key}`;
    const groups = await em.find(IntegrationSubscription, { workspaceId });
    const groupIds = groups.map((group) => group.id);
    publishTargetEvent(
      em,
      {
        workspaceId,
        actorId: 'member-owner',
        eventType: 'target.progress',
        payload: {
          workspaceName: `Workspace ${key}`,
          label: 'Revenue',
          unit: 'đ',
          actorName: 'Owner Name',
          amount: 1,
          reason: 'Deal',
          achieved: 1,
          total: 100,
          path: `/ws-${key}/targets`,
        },
      },
      await findTargetRecipients(em, workspaceId, 'target.progress', groupIds),
    );
    await em.flush();
  };
  const reload = (subscriptionId?: string) =>
    db()
      .em.fork()
      .find(IntegrationDelivery, subscriptionId ? { subscriptionId } : {}, {
        orderBy: { createdAt: 'ASC', id: 'ASC' },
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
    await em.nativeDelete(IntegrationLinkCode, {});
    await em.nativeDelete(WorkspaceLarkIntegration, {});
  });

  after(async () => {
    await dropIntegrationTestOrm(orm);
  });

  it('leases one delivery per subscription in creation order and acknowledges it', async () => {
    const [subscription] = await subscribe(telegramSubscription('a'));
    await publish('first');
    await publish('second');

    const [bundle, ...rest] = await claim();
    assert.equal(rest.length, 0);
    assert.equal(bundle.destinationId, subscription.destinationId);
    assert.equal(JSON.parse(bundle.items[0].payloadJson).summary, 'first');
    // The subscription is leased: no second bundle until the first is settled.
    assert.equal((await claim('worker-2')).length, 0);

    assert.equal(
      (
        await deliveries().acknowledge({
          deliveryIds: bundle.deliveryIds,
          workerId: 'other',
        })
      ).success,
      false,
    );
    const ack = await deliveries().acknowledge({
      deliveryIds: bundle.deliveryIds,
      workerId: WORKER,
    });
    assert.equal(ack.success, true);

    const [next] = await claim();
    assert.equal(JSON.parse(next.items[0].payloadJson).summary, 'second');
    const states = await reload();
    assert.deepEqual(
      states.map((delivery) => delivery.status),
      ['sent', 'pending'],
    );
  });

  it('keeps delivering to healthy destinations while another one backs off', async () => {
    const [failing, healthy] = await subscribe(
      telegramSubscription('a'),
      telegramSubscription('a', { destinationId: '-1005' }),
    );
    await publish('one');

    const bundles = await claim();
    assert.equal(bundles.length, 2);
    const failingBundle = bundles.find((b) => b.subscriptionId === failing.id)!;
    const healthyBundle = bundles.find((b) => b.subscriptionId === healthy.id)!;
    await deliveries().fail({
      deliveryIds: failingBundle.deliveryIds,
      workerId: WORKER,
      errorCode: '429',
      retryable: true,
      retryAfterSeconds: 120,
    });
    await deliveries().acknowledge({
      deliveryIds: healthyBundle.deliveryIds,
      workerId: WORKER,
    });

    await publish('two');
    const next = await claim();
    // The failing destination waits for its retry (and keeps order); the healthy one continues.
    assert.deepEqual(
      next.map((bundle) => bundle.subscriptionId),
      [healthy.id],
    );
    const [retrying] = await reload(failing.id);
    assert.equal(retrying.status, 'pending');
    assert.equal(retrying.lastErrorCode, '429');
    assert.ok(
      retrying.nextAttemptAt && retrying.nextAttemptAt.getTime() > Date.now() + 100_000,
    );
  });

  it('disables the subscription and cancels its backlog when the destination is gone', async () => {
    const [subscription] = await subscribe(telegramSubscription('a'));
    await publish('one');
    await publish('two');
    const [bundle] = await claim();
    await deliveries().fail({
      deliveryIds: bundle.deliveryIds,
      workerId: WORKER,
      errorCode: '403',
      disableSubscription: true,
    });

    const em = db().em.fork();
    const stored = await em.findOneOrFail(IntegrationSubscription, {
      id: subscription.id,
    });
    assert.equal(stored.status, 'needs_config');
    assert.equal(stored.lastErrorCode, '403');
    assert.deepEqual(
      (await reload()).map((delivery) => delivery.status),
      ['cancelled', 'cancelled'],
    );
    // New activity is not queued for a subscription that needs configuration.
    await publish('three');
    assert.equal((await reload()).length, 2);
  });

  it('bundles a bulk operation into one claim after the quiet window', async () => {
    await subscribe(telegramSubscription('a'));
    const correlationId = randomUUID();
    for (const summary of ['b1', 'b2', 'b3']) {
      // oxlint-disable-next-line no-await-in-loop -- keep creation order deterministic
      await publish(summary, correlationId);
    }
    assert.equal((await claim()).length, 0, 'bulk is held during the quiet window');

    await db()
      .em.fork()
      .nativeUpdate(
        IntegrationDelivery,
        { correlationId },
        { createdAt: new Date(Date.now() - 10_000) },
      );
    const [bundle, ...rest] = await claim();
    assert.equal(rest.length, 0);
    assert.equal(bundle.correlationId, correlationId);
    assert.equal(bundle.deliveryIds.length, 3);
    assert.deepEqual(
      bundle.items.map((item) => JSON.parse(item.payloadJson).summary).sort(),
      ['b1', 'b2', 'b3'],
    );
  });

  it('does not hold a bulk operation back forever while events keep arriving', async () => {
    await subscribe(telegramSubscription('a'));
    const correlationId = randomUUID();
    await publish('old', correlationId);
    await db()
      .em.fork()
      .nativeUpdate(
        IntegrationDelivery,
        { correlationId },
        { createdAt: new Date(Date.now() - 61_000) },
      );
    await publish('fresh', correlationId);
    const [bundle] = await claim();
    assert.equal(bundle?.deliveryIds.length, 2);
  });

  it('claims only the requested channel', async () => {
    await subscribe(
      telegramSubscription('a', {
        channel: 'slack' as IntegrationChannel,
        eventFilter: ['issue.status_changed'],
      }),
    );
    await publish('for slack only');
    assert.equal((await reload()).length, 1);
    assert.equal((await claim()).length, 0);
  });

  it('gives each channel its own delivery of a target event', async () => {
    await enableLark('a');
    const [telegram, lark] = await subscribe(
      workspaceTelegram('a'),
      larkSubscription('a'),
    );
    await publishProgress();
    assert.equal(await db().em.fork().count(IntegrationEvent, {}), 1);

    const [larkBundle, ...otherLark] = await claim(WORKER, 'lark');
    assert.equal(otherLark.length, 0);
    assert.equal(larkBundle.subscriptionId, lark.id);
    assert.equal(larkBundle.destinationId, 'oc_a');
    assert.deepEqual(larkBundle.lark, {
      appId: 'cli_a',
      appSecretCiphertext: 'ciphertext-a',
      domain: 'https://open.larksuite.com',
    });
    const [telegramBundle, ...otherTelegram] = await claim();
    assert.equal(otherTelegram.length, 0);
    assert.equal(telegramBundle.subscriptionId, telegram.id);
    assert.equal(telegramBundle.lark, undefined);
  });

  it('queues nothing for Lark while the integration is missing or off', async () => {
    const [telegram] = await subscribe(workspaceTelegram('a'), larkSubscription('a'));
    // Another workspace's integration does not count.
    await enableLark('b');
    await publishProgress();
    await db()
      .em.fork()
      .persist(larkIntegration('a', { enabled: false }))
      .flush();
    await publishProgress();
    assert.deepEqual(
      (await reload()).map((delivery) => delivery.subscriptionId),
      [telegram.id, telegram.id],
    );
  });

  it('drops waiting Lark messages once the integration is turned off', async () => {
    await enableLark('a', 'b');
    const [off, on] = await subscribe(larkSubscription('a'), larkSubscription('b'));
    await publishProgress('a');
    await publishProgress('a');
    await publishProgress('b');
    await db()
      .em.fork()
      .nativeUpdate(
        WorkspaceLarkIntegration,
        { workspaceId: 'workspace-a' },
        { enabled: false },
      );

    // With room for one bundle, the oldest message is the one that cannot be sent.
    assert.deepEqual(await claim(WORKER, 'lark', 1), []);
    assert.deepEqual(
      (await reload(off.id)).map(({ status, lastErrorCode, attempts }) => [
        status,
        lastErrorCode,
        attempts,
      ]),
      [
        ['cancelled', 'lark_integration_disabled', 0],
        ['cancelled', 'lark_integration_disabled', 0],
      ],
    );
    const [bundle] = await claim(WORKER, 'lark', 1);
    assert.equal(bundle.subscriptionId, on.id);
    assert.equal(bundle.lark?.appId, 'cli_b');
    // The group itself is fine and works again with the integration.
    const group = await db()
      .em.fork()
      .findOneOrFail(IntegrationSubscription, { id: off.id });
    assert.equal(group.status, 'active');
  });

  it('follows supergroup migration and destination removal', async () => {
    const [subscription] = await subscribe(telegramSubscription('a'));
    const migrated = await deliveries().updateDestination(
      'telegram',
      '-1001',
      '-1009999',
    );
    assert.equal(migrated.affected, 1);
    await publish('after migration');
    const [bundle] = await claim();
    assert.equal(bundle.destinationId, '-1009999');
    await deliveries().acknowledge({ deliveryIds: bundle.deliveryIds, workerId: WORKER });

    const removed = await deliveries().markDestinationRemoved(
      'telegram',
      '-1009999',
      'kicked',
    );
    assert.equal(removed.affected, 1);
    const stored = await db()
      .em.fork()
      .findOneOrFail(IntegrationSubscription, { id: subscription.id });
    assert.equal(stored.status, 'needs_config');
    assert.equal(stored.lastErrorCode, 'kicked');
  });

  it('keeps the targets of a chat whose supergroup was linked before the upgrade', async () => {
    const scope = { scopeType: 'workspace', scopeId: 'workspace-a' } as const;
    const old = telegramSubscription('a', { ...scope, destinationId: '-1001' });
    const upgraded = telegramSubscription('a', { ...scope, destinationId: '-1009999' });
    await subscribe(old, upgraded);
    const target = (targetId: string, workspaceId: string, groupIds: string[]) =>
      new TargetNotificationConfig({
        targetId,
        workspaceId,
        groupIds,
        remindersEnabled: true,
        times: ['09:00'],
        mentionMemberIds: [],
        lastSlot: '2026-12-30 09:00',
        updatedBy: 'member-owner',
      });
    await db()
      .em.fork()
      .persist([
        target('old', 'workspace-a', ['other', old.id]),
        target('both', 'workspace-a', [old.id, upgraded.id]),
        target('elsewhere', 'workspace-b', [old.id]),
      ])
      .flush();

    await deliveries().updateDestination('telegram', '-1001', '-1009999');

    const stored = await db().em.fork().find(TargetNotificationConfig, {});
    assert.deepEqual(
      Object.fromEntries(stored.map((item) => [item.targetId, item.groupIds])),
      { old: ['other', upgraded.id], both: [upgraded.id], elsewhere: [old.id] },
    );
  });

  it('links a chat with a single-use code scoped to its project', async () => {
    const { code } = await linkCodes().create({
      workspaceId: 'workspace-b',
      scopeType: 'project',
      scopeId: 'project-b',
      channel: 'telegram',
      createdBy: 'member-owner',
    });
    assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);

    const wrongChannel = await linkCodes().consume({
      channel: 'slack',
      code,
      destinationId: '-100777',
    });
    assert.equal(wrongChannel.success, false);

    const linked = await linkCodes().consume({
      channel: 'telegram',
      code: ` ${code.toLowerCase()} `,
      destinationId: '-100777',
      destinationName: 'Team chat',
    });
    assert.deepEqual(linked, {
      success: true,
      scopeName: 'Project B',
      scopeType: 'project',
    });
    const reused = await linkCodes().consume({
      channel: 'telegram',
      code,
      destinationId: '-100778',
    });
    assert.equal(reused.success, false);
    assert.equal(reused.errorCode, 'invalid_or_expired_code');
    // A replay from the same group (bot restarted before confirming) succeeds again.
    const replayed = await linkCodes().consume({
      channel: 'telegram',
      code,
      destinationId: '-100777',
    });
    assert.deepEqual(replayed, {
      success: true,
      scopeName: 'Project B',
      scopeType: 'project',
    });

    const [subscription] = await db().em.fork().find(IntegrationSubscription, {});
    assert.equal(subscription.workspaceId, 'workspace-b');
    assert.equal(subscription.scopeId, 'project-b');
    assert.equal(subscription.destinationName, 'Team chat');
    assert.ok(subscription.eventFilter.includes('issue.commented'));

    const em = db().em.fork();
    const expired = await linkCodes().create({
      workspaceId: 'workspace-a',
      scopeType: 'project',
      scopeId: 'project-a',
      channel: 'telegram',
      createdBy: 'member-owner',
    });
    await em.nativeUpdate(
      IntegrationLinkCode,
      { usedAt: null },
      { expiresAt: new Date(0) },
    );
    const late = await linkCodes().consume({
      channel: 'telegram',
      code: expired.code,
      destinationId: '-100779',
    });
    assert.equal(late.success, false);
  });

  it('purges settled rows past retention', async () => {
    await subscribe(telegramSubscription('a'));
    await publish('old');
    const [bundle] = await claim();
    await deliveries().acknowledge({ deliveryIds: bundle.deliveryIds, workerId: WORKER });
    const em = db().em.fork();
    const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    await em.nativeUpdate(IntegrationDelivery, {}, { updatedAt: old });
    await em.nativeUpdate(IntegrationEvent, {}, { createdAt: old });

    await deliveries().purgeExpired();
    assert.equal((await reload()).length, 0);
    assert.equal(await db().em.fork().count(IntegrationEvent, {}), 0);
  });
});
