import type { IssueAssignmentDelivery, ProjectGrpcService } from '@app/common';
import { defaultHttpInstance } from '@larksuiteoapi/node-sdk';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { format } from 'node:util';
import { of } from 'rxjs';
import { LarkAssignmentWorker } from './lark-assignment-worker';
import {
  createLarkEventDispatcher,
  createLarkSocket,
  getLarkClient,
} from './lark-client';
import { LarkCommandListener } from './lark-command-listener';
import type { AgentTurnService } from '../agent/agent-turn.service';

// Both load ES modules that Jest cannot; only these values are needed here.
jest.mock('@app/common', () => ({ decryptSecret: (secret: string) => secret }));
jest.mock('@app/core', () => ({
  MicroserviceName: {},
  MS_INJECTION_TOKEN: () => 'token',
}));

const SECRET = 'top-secret-value';
/** Nothing listens on this port. */
const UNREACHABLE = 'http://127.0.0.1:1';

interface Recorded {
  url: string;
  authorization?: string;
  body: Record<string, string>;
}

describe('Lark app credentials', () => {
  let server: Server;
  let lark: string;
  let requests: Recorded[];
  let printed: string[];

  beforeAll(async () => {
    Logger.overrideLogger(false);
    // Gives out a token only for the right secret, as Lark does.
    server = createServer((request, response) => {
      let raw = '';
      request.on('data', (chunk) => (raw += chunk));
      request.on('end', () => {
        const body = raw ? JSON.parse(raw) : {};
        requests.push({
          url: request.url!,
          authorization: request.headers.authorization,
          body,
        });
        const isToken = request.url!.includes('tenant_access_token');
        const reply = !isToken
          ? { code: 0, bot: { open_id: 'ou_bot' } }
          : body.app_secret === SECRET
            ? { code: 0, tenant_access_token: 'good-token', expire: 7200 }
            : { code: 10014, msg: 'app secret invalid' };
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(reply));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    lark = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  beforeEach(() => {
    jest.clearAllMocks();
    requests = [];
    printed = [];
    for (const method of ['error', 'warn', 'info', 'log', 'debug', 'trace'] as const) {
      jest
        .spyOn(console, method)
        .mockImplementation((...args) => void printed.push(format(...args)));
    }
  });
  afterEach(() => jest.restoreAllMocks());

  const acknowledge = jest.fn(() => of({ success: true }));
  const fail = jest.fn((_request: { errorCode: string }) => of({ success: true }));

  const assign = (appId: string, appSecretCiphertext: string, domain = lark) => {
    const worker = new LarkAssignmentWorker(
      {
        acknowledgeIssueAssignmentNotification: acknowledge,
        failIssueAssignmentNotification: fail,
      } as unknown as ProjectGrpcService,
      {} as ConfigService,
    );
    const { deliver } = worker as unknown as {
      deliver(delivery: IssueAssignmentDelivery): Promise<void>;
    };
    return deliver.call(worker, {
      id: 'delivery-1',
      workspaceId: 'w1',
      issueIdentifier: 'CAP-1',
      issueTitle: 'Private title',
      assigneeName: 'An',
      openId: 'ou_1',
      appId,
      appSecretCiphertext,
      domain,
      groupChatId: 'oc_1',
    });
  };

  const listen = async (appId: string, appSecret: string, domain = lark) => {
    const listener = new LarkCommandListener(
      {} as ProjectGrpcService,
      {} as AgentTurnService,
    );
    const { connect } = listener as unknown as {
      connect(key: string, app: object): Promise<void>;
    };
    await connect.call(listener, 'app', {
      appId,
      appSecret,
      domain,
      workspacesByChat: new Map(),
    });
    listener.onModuleDestroy();
  };

  const messages = () => requests.filter(({ url }) => url.includes('/im/v1/messages'));
  const botLookups = () => requests.filter(({ url }) => url.includes('/bot/v3/info'));

  it('are not printed when an assignment cannot be sent', async () => {
    await assign('cli_offline_worker', SECRET, UNREACHABLE);
    expect(fail).toHaveBeenCalled();
    expect(printed.join('\n')).not.toContain(SECRET);
  });

  it('are not printed when the command listener cannot connect', async () => {
    await listen('cli_offline_listener', SECRET, UNREACHABLE);
    expect(printed.join('\n')).not.toContain(SECRET);
  });

  it('are left out of what the socket reports while it reconnects', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn');
    const warned = new Promise<void>((resolve) =>
      warn.mockImplementation(() => resolve()),
    );
    const socket = createLarkSocket(
      { appId: 'cli_0123456789abcdef', appSecret: SECRET, domain: UNREACHABLE },
      { onReady: jest.fn(), onError: jest.fn() },
    );
    await socket.start({ eventDispatcher: createLarkEventDispatcher() });
    await warned;
    socket.close({ force: true });
    expect(format(warn.mock.calls)).toContain('[ws] connect ECONNREFUSED');
    expect(format(warn.mock.calls)).not.toContain(SECRET);
    expect(printed).toEqual([]);
  });

  it('must be right for every assignment, also when the app is already in use', async () => {
    await assign('cli_shared_worker', SECRET);
    expect(messages()).toHaveLength(1);
    expect(messages()[0].body.uuid).toBe('delivery-1');
    await assign('cli_shared_worker', 'wrong-secret');
    expect(messages()).toHaveLength(1);
    expect(acknowledge).toHaveBeenCalledTimes(1);
  });

  it('share one token between messages of the same app', async () => {
    await assign('cli_reused', SECRET);
    await assign('cli_reused', SECRET);
    expect(messages()).toHaveLength(2);
    expect(requests).toHaveLength(3);
  });

  it('are not kept for every app that was ever tried', () => {
    const app = (appSecret: string) => ({ appId: 'cli_lru', appSecret, domain: lark });
    const used = getLarkClient(app('used'));
    const unused = getLarkClient(app('unused'));
    for (let i = 0; i < 99; i += 1) {
      getLarkClient(app(`wrong-${i}`));
      // Compared here: Jest cannot print a client when the check fails.
      expect(getLarkClient(app('used')) === used).toBe(true);
    }
    expect(getLarkClient(app('unused')) === unused).toBe(false);
  });

  it('are given up on when Lark never answers', async () => {
    const timeouts: (number | undefined)[] = [];
    const { adapter } = defaultHttpInstance.defaults;
    defaultHttpInstance.defaults.adapter = async (config) => {
      timeouts.push(config.timeout);
      throw new Error('stop here');
    };
    try {
      await assign('cli_silent', SECRET);
    } finally {
      defaultHttpInstance.defaults.adapter = adapter;
    }
    expect(timeouts).toEqual([15_000]);
  });

  it('must be right for the listener, also when the app is already in use', async () => {
    await assign('cli_shared_listener', SECRET);
    await listen('cli_shared_listener', 'wrong-secret');
    expect(botLookups()).toHaveLength(0);
  });
});
