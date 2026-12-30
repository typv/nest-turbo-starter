import type { IntegrationDeliveryBundle, ProjectGrpcService } from '@app/common';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { LarkDeliveryWorker } from './lark-delivery-worker';
import { sendLarkMessage } from './lark-message-sender';

// Both load ES modules that Jest cannot; only these values are needed here.
jest.mock('@app/common', () => ({
  decryptSecret: (secret: string) => {
    if (secret === 'sealed-badly') throw new Error('Encrypted secret is invalid');
    return `plain-${secret}`;
  },
}));
jest.mock('@app/core', () => ({
  MicroserviceName: {},
  MS_INJECTION_TOKEN: () => 'token',
}));
jest.mock('./lark-message-sender');

const send = jest.mocked(sendLarkMessage);
const payloadJson = JSON.stringify({
  label: 'Private label',
  unit: 'đ',
  actorName: 'An',
  amount: 1,
  reason: 'x',
  achieved: 1,
  total: 2,
  path: '/acme/targets',
});
const bundle = (
  id: string,
  overrides: Partial<IntegrationDeliveryBundle> = {},
): IntegrationDeliveryBundle => ({
  deliveryIds: [id],
  subscriptionId: `subscription-${id}`,
  destinationId: `oc_${id}`,
  items: [{ eventType: 'target.progress', payloadJson, createdAt: '' }],
  attempts: 1,
  lark: { appId: 'cli_1', appSecretCiphertext: 'sealed', domain: 'https://lark.test' },
  ...overrides,
});

describe('LarkDeliveryWorker', () => {
  const claim = jest.fn();
  const acknowledge = jest.fn();
  const fail = jest.fn();
  let logged: string[];

  beforeEach(() => {
    jest.resetAllMocks();
    logged = [];
    for (const level of ['log', 'warn', 'error'] as const) {
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((message) => void logged.push(String(message)));
    }
    acknowledge.mockReturnValue(of({ success: true }));
    fail.mockReturnValue(of({ success: true }));
    send.mockResolvedValue();
  });

  const run = async (...bundles: IntegrationDeliveryBundle[]) => {
    claim.mockReturnValue(of({ bundles }));
    const worker = new LarkDeliveryWorker(
      {
        claimIntegrationDeliveries: claim,
        acknowledgeIntegrationDelivery: acknowledge,
        failIntegrationDelivery: fail,
      } as unknown as ProjectGrpcService,
      { get: () => 'https://pm.example.test' } as unknown as ConfigService,
    );
    await (worker as unknown as { poll(): Promise<void> }).poll();
    expect(logged.join('\n')).not.toMatch(/oc_|cli_|sealed|Private|ou_/);
    return worker;
  };

  it('sends a message to its group and acknowledges it', async () => {
    const worker = await run(bundle('1'));
    expect(claim).toHaveBeenCalledWith(
      expect.objectContaining({ channel: 'lark', limit: 10, leaseSeconds: 60 }),
    );
    expect(send).toHaveBeenCalledWith(
      { appId: 'cli_1', appSecret: 'plain-sealed', domain: 'https://lark.test' },
      'oc_1',
      expect.objectContaining({ title: '📈 Private label' }),
      '1',
    );
    expect(acknowledge).toHaveBeenCalledWith(
      expect.objectContaining({ deliveryIds: ['1'] }),
    );
    expect(fail).not.toHaveBeenCalled();
    expect(worker.getHealth()).toEqual({
      worker: 'idle',
      lastSuccessfulPollAt: expect.any(String),
      lastErrorCode: null,
    });
  });

  it('sends server messages with their tags', async () => {
    const server = {
      projectName: 'Private project',
      monitorName: 'Private API',
      host: 'private.test',
      errorCode: 'dns',
      startedAt: '2026-12-30T07:05:00.000Z',
      endedAt: null,
      timezone: 'Asia/Ho_Chi_Minh',
      mentions: [{ name: 'An', openId: 'ou_an', telegramUsername: null }],
      mentionAll: true,
      path: '/acme/project/p1/uptime',
    };
    const item = { eventType: 'project.server_down', createdAt: '' };
    await run(bundle('1', { items: [{ ...item, payloadJson: JSON.stringify(server) }] }));
    const [, , message] = send.mock.calls[0];
    expect(message.title).toBe('🔴 Server chết: Private API');
    expect(JSON.stringify(message.content)).toContain('"user_id":"all"');
    expect(JSON.stringify(message.content)).toContain('"user_id":"ou_an"');
    expect(message.fallbacks).toHaveLength(2);
    expect(acknowledge).toHaveBeenCalled();
  });

  it('stops a group that cannot be used, without holding up the others', async () => {
    send.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 230002 }));
    await run(bundle('1'), bundle('2'));
    expect(fail).toHaveBeenCalledTimes(1);
    expect(fail).toHaveBeenCalledWith(
      expect.objectContaining({
        deliveryIds: ['1'],
        errorCode: 'lark_230002',
        disableSubscription: true,
      }),
    );
    expect(acknowledge).toHaveBeenCalledWith(
      expect.objectContaining({ deliveryIds: ['2'] }),
    );
  });

  it.each([
    [230020, true],
    [230049, false],
  ])('retries %i, for as long as it takes: %s', async (code, keepRetrying) => {
    send.mockRejectedValue(Object.assign(new Error('x'), { code }));
    await run(bundle('1'));
    expect(fail).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: `lark_${code}`,
        retryable: true,
        keepRetrying,
      }),
    );
  });

  it('gives up on a message that Lark refuses', async () => {
    send.mockRejectedValue(Object.assign(new Error('x'), { code: 230025 }));
    await run(bundle('1'));
    expect(fail).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'lark_230025', retryable: false }),
    );
  });

  it.each([
    ['the app is gone', { lark: undefined }, 'lark_integration_disabled'],
    [
      'the event is unknown',
      { items: [{ eventType: 'issue.created', payloadJson, createdAt: '' }] },
      'unrenderable_payload',
    ],
    ['there is nothing in it', { items: undefined }, 'unrenderable_payload'],
  ])('gives up without sending when %s', async (_name, overrides, errorCode) => {
    await run(bundle('1', overrides));
    expect(send).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode, retryable: false }),
    );
  });

  it('waits for the server to be able to read the app secret', async () => {
    const lark = { ...bundle('1').lark!, appSecretCiphertext: 'sealed-badly' };
    await run(bundle('1', { lark }));
    expect(send).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: 'lark_secret_unreadable',
        retryable: true,
        retryAfterSeconds: 60,
        keepRetrying: true,
      }),
    );
  });

  it('leaves a sent message alone when it cannot be acknowledged', async () => {
    acknowledge.mockReturnValue(throwError(() => new Error('unavailable')));
    await run(bundle('1'));
    expect(send).toHaveBeenCalledTimes(1);
    expect(fail).not.toHaveBeenCalled();
  });

  it('survives a project-service that is down or does not know the channel', async () => {
    claim.mockReset();
    const worker = await run();
    claim.mockReturnValue(throwError(() => Object.assign(new Error('x'), { code: 3 })));
    await (worker as unknown as { poll(): Promise<void> }).poll();
    expect(worker.getHealth()).toMatchObject({ worker: 'idle', lastErrorCode: '3' });
  });
});
