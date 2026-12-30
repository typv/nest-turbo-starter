import {
  GRPC_LOADER_OPTIONS,
  PROJECT_GRPC_SERVICE,
  PROJECT_PROTO_PATH,
  ProjectGrpcService,
} from '@app/common';
import { EntityManager, MikroORM } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { INestMicroservice, Inject, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ClientGrpc, ClientProxyFactory, Transport } from '@nestjs/microservices';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- Nest decorators require reflect metadata.
import 'reflect-metadata';
import { firstValueFrom } from 'rxjs';
import { IntegrationDeliveryGrpcController } from './integration-delivery.grpc.controller';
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

const GRPC_URL = '127.0.0.1:55433';
let testOrm: MikroORM<PostgreSqlDriver> | undefined;

// tsx does not emit design:paramtypes; bind constructor tokens explicitly.
Inject(IntegrationDeliveryService)(IntegrationDeliveryGrpcController, undefined, 0);
Inject(IntegrationLinkCodeService)(IntegrationDeliveryGrpcController, undefined, 1);
Inject(EntityManager)(IntegrationDeliveryGrpcController, undefined, 2);

@Module({
  controllers: [IntegrationDeliveryGrpcController],
  providers: [
    {
      provide: EntityManager,
      useFactory: () => {
        if (!testOrm) throw new Error('Test database is not initialized');
        return testOrm.em;
      },
    },
    {
      provide: IntegrationDeliveryService,
      useFactory: (em: EntityManager) => new IntegrationDeliveryService(em),
      inject: [EntityManager],
    },
    {
      provide: IntegrationLinkCodeService,
      useFactory: (em: EntityManager) => new IntegrationLinkCodeService(em),
      inject: [EntityManager],
    },
  ],
})
class GrpcContractTestModule {}

describe('Integration delivery gRPC wire contract', () => {
  let server: INestMicroservice | undefined;
  let client: ClientGrpc | undefined;
  let project: ProjectGrpcService;

  before(async () => {
    testOrm = await createIntegrationTestOrm();
    await seedIntegrationFixtures(testOrm.em.fork());
    const grpcOptions = {
      url: GRPC_URL,
      package: 'project',
      protoPath: PROJECT_PROTO_PATH,
      loader: GRPC_LOADER_OPTIONS,
    };
    server = await NestFactory.createMicroservice(GrpcContractTestModule, {
      transport: Transport.GRPC,
      options: grpcOptions,
      logger: false,
    });
    await server.listen();
    client = ClientProxyFactory.create({
      transport: Transport.GRPC,
      options: grpcOptions,
    }) as unknown as ClientGrpc;
    project = client.getService<ProjectGrpcService>(PROJECT_GRPC_SERVICE);
  });

  after(async () => {
    (client as unknown as { close?: () => void })?.close?.();
    await server?.close();
    await dropIntegrationTestOrm(testOrm);
  });

  it('round-trips link, claim, fail and acknowledge with camelCase fields', async () => {
    const { code } = await new IntegrationLinkCodeService(testOrm!.em.fork()).create({
      workspaceId: 'workspace-a',
      scopeType: 'project',
      scopeId: 'project-a',
      channel: 'telegram',
      createdBy: 'member-owner',
    });
    const linked = await firstValueFrom(
      project.consumeIntegrationLinkCode({
        channel: 'telegram',
        code,
        destinationId: '-1004242',
        destinationName: 'Wire test',
      }),
    );
    assert.equal(linked.success, true);
    assert.equal(linked.scopeName, 'Project A');
    assert.equal(linked.scopeType, 'project');

    const empty = await firstValueFrom(
      project.claimIntegrationDeliveries({
        channel: 'telegram',
        workerId: 'wire-worker',
        limit: 5,
        leaseSeconds: 30,
      }),
    );
    assert.deepEqual(empty.bundles ?? [], []);

    const em = testOrm!.em.fork();
    em.persist(telegramSubscription('a', { destinationId: '-1004343' }));
    await em.flush();
    await publishIntegrationEvent(em, {
      projectId: 'project-a',
      eventType: 'issue.created',
      actorId: 'member-owner',
      summary: 'created this issue',
      issue: { identifier: 'A-1', title: 'Issue in project a' },
    });
    await em.flush();

    const claimed = await firstValueFrom(
      project.claimIntegrationDeliveries({
        channel: 'telegram',
        workerId: 'wire-worker',
        limit: 5,
        leaseSeconds: 30,
      }),
    );
    const bundles = claimed.bundles ?? [];
    assert.equal(bundles.length, 2);
    const bundle = bundles.find((item) => item.destinationId === '-1004343')!;
    assert.equal(bundle.deliveryIds.length, 1);
    assert.equal(bundle.attempts, 1);
    assert.ok(!bundle.lark);
    assert.equal(bundle.items[0].eventType, 'issue.created');
    assert.equal(JSON.parse(bundle.items[0].payloadJson).path, '/ws-a/issue/A-1');

    const failed = await firstValueFrom(
      project.failIntegrationDelivery({
        deliveryIds: bundle.deliveryIds,
        workerId: 'wire-worker',
        errorCode: 'telegram_429',
        retryable: true,
        retryAfterSeconds: 1,
      }),
    );
    assert.equal(failed.success, true);

    const other = bundles.find((item) => item.destinationId === '-1004242')!;
    const acked = await firstValueFrom(
      project.acknowledgeIntegrationDelivery({
        deliveryIds: other.deliveryIds,
        workerId: 'wire-worker',
      }),
    );
    assert.equal(acked.success, true);
    assert.equal(acked.affected, 1);

    const removed = await firstValueFrom(
      project.markIntegrationDestinationRemoved({
        channel: 'telegram',
        destinationId: '-1004242',
        errorCode: 'bot_removed',
      }),
    );
    assert.equal(removed.affected, 1);
  });

  it('carries the encrypted Lark app of the workspace with its messages', async () => {
    const em = testOrm!.em.fork();
    const group = larkSubscription('a');
    await em.persist([larkIntegration('a'), group]).flush();
    publishTargetEvent(
      em,
      {
        workspaceId: 'workspace-a',
        eventType: 'target.reminder',
        actorId: 'system',
        payload: {
          targetId: 'target',
          workspaceName: 'Workspace a',
          targets: [],
          moreCount: 0,
          mentions: [{ name: 'Lan', openId: 'ou_lan' }],
          path: '/ws-a/targets',
        },
      },
      await findTargetRecipients(em, 'workspace-a', 'target.reminder', [group.id]),
    );
    await em.flush();
    const { bundles = [] } = await firstValueFrom(
      project.claimIntegrationDeliveries({
        channel: 'lark',
        workerId: 'wire-worker',
        limit: 5,
        leaseSeconds: 30,
      }),
    );
    assert.equal(bundles.length, 1);
    assert.equal(bundles[0].destinationId, 'oc_a');
    assert.deepEqual(
      { ...bundles[0].lark },
      {
        appId: 'cli_a',
        appSecretCiphertext: 'ciphertext-a',
        domain: 'https://open.larksuite.com',
      },
    );
    assert.deepEqual(JSON.parse(bundles[0].items[0].payloadJson).mentions, [
      { name: 'Lan', openId: 'ou_lan' },
    ]);
  });
});
