import { BeginLarkAgentTurnResponse, ProjectGrpcService } from '@app/common';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { AgentModelClient } from './agent-model-client';
import { AgentOutcome, AgentRunner } from './agent-runner';
import { AgentMessage, AgentTurnService } from './agent-turn.service';

const OK: BeginLarkAgentTurnResponse = {
  status: 'ok',
  accessToken: 'circle_agent_secret',
  memberId: 'm1',
  memberName: 'Tuấn',
  members: [{ memberId: 'm2', name: 'Khôi', openId: 'ou_2' }],
};
const ANSWER: AgentOutcome = {
  status: 'done',
  text: 'Có 3 issue',
  reports: [],
  held: [],
  names: new Map(),
};
const line = (text: unknown) => [[{ tag: 'text', text }]];

// Both load ES modules that Jest cannot; only these values are needed here.
jest.mock('@app/common', () => ({}));
jest.mock('@app/core', () => ({
  MicroserviceName: {},
  MS_INJECTION_TOKEN: () => 'token',
}));

describe('AgentTurnService', () => {
  const begin = jest.fn();
  const run = jest.fn();
  const reply = jest.fn();
  const runCommand = jest.fn();
  const written: unknown[] = [];
  let service: AgentTurnService;
  let message: AgentMessage;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    for (const level of ['log', 'error'] as const) {
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((...args) => void written.push(...args));
    }
    begin.mockReturnValue(of(OK));
    run.mockResolvedValue(ANSWER);
    service = new AgentTurnService(
      { beginLarkAgentTurn: begin } as unknown as ProjectGrpcService,
      { get: () => 200 } as unknown as ConfigService,
      { isConfigured: () => true } as unknown as AgentModelClient,
      { run } as unknown as AgentRunner,
    );
    message = {
      workspaceId: 'w1',
      groupChatId: 'oc_1',
      messageId: 'om_1',
      senderOpenId: 'ou_1',
      text: '@_user_2 có gì?',
      mentions: [{ key: '@_user_2', openId: 'ou_2', name: 'khoi' }],
      reply,
      runCommand,
    };
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const settle = () => jest.advanceTimersByTimeAsync(0);

  it('runs with the settings that came with the turn', async () => {
    begin.mockReturnValue(
      of({ ...OK, agentConfigJson: JSON.stringify({ instructions: 'Xưng em' }) }),
    );
    await service.start(message);
    await settle();
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({ instructions: 'Xưng em', rules: [] }),
        systemPrompt: expect.stringContaining('Xưng em'),
      }),
    );
  });

  it('does not run without settings it cannot read', async () => {
    begin.mockReturnValue(of({ ...OK, agentConfigJson: '{"toolAccess":' }));
    await service.start(message);
    await settle();
    expect(run).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith(line(expect.stringContaining('PM đang gặp lỗi')));
  });

  it('registers the message, then answers it', async () => {
    expect(await service.start(message)).toBe(true);
    await settle();
    expect(begin).toHaveBeenCalledWith({
      workspaceId: 'w1',
      groupChatId: 'oc_1',
      messageId: 'om_1',
      senderOpenId: 'ou_1',
      dailyLimit: 200,
    });
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        accessToken: 'circle_agent_secret',
        text: 'Khôi (member id: m2) có gì?',
      }),
    );
    expect(reply.mock.calls).toEqual([[line('Có 3 issue')]]);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(reply).toHaveBeenCalledTimes(1);
  });

  it('ignores a message that Lark delivers again', async () => {
    begin.mockReturnValue(of({ status: 'duplicate' }));
    expect(await service.start(message)).toBe(true);
    await settle();
    expect(run).not.toHaveBeenCalled();
    expect(reply).not.toHaveBeenCalled();
  });

  it('leaves the message to the caller when the agent is off in the workspace', async () => {
    begin.mockReturnValue(of({ status: 'rejected', errorCode: 'agent_disabled' }));
    expect(await service.start(message)).toBe(false);
    expect(reply).not.toHaveBeenCalled();
  });

  it.each([
    ['sender_not_linked', 'chưa được nối với PM'],
    ['integration_unavailable', 'Nhóm này chưa được nối'],
    ['not_allowed', 'không cho phép'],
    ['', 'đang gặp lỗi'],
  ])('explains the refusal %s', async (errorCode, text) => {
    begin.mockReturnValue(of({ status: 'rejected', errorCode }));
    expect(await service.start(message)).toBe(true);
    expect(reply).toHaveBeenCalledWith(line(expect.stringContaining(text)));
    expect(run).not.toHaveBeenCalled();
  });

  it('still runs commands when the daily limit is reached', async () => {
    begin.mockReturnValue(of({ status: 'rejected', errorCode: 'agent_daily_limit' }));
    expect(await service.start(message)).toBe(true);
    expect(runCommand).toHaveBeenCalledWith(expect.stringContaining('hết lượt'));
    expect(run).not.toHaveBeenCalled();
  });

  it('throws when PM is unreachable, so that Lark delivers the message again', async () => {
    begin.mockReturnValue(throwError(() => new Error('unavailable')));
    await expect(service.start(message)).rejects.toThrow('unavailable');
  });

  it('says once that it is working when the answer takes long', async () => {
    let finish: (outcome: AgentOutcome) => void;
    run.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await service.start(message);
    await jest.advanceTimersByTimeAsync(9_999);
    expect(reply).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(40_000);
    finish(ANSWER);
    await settle();
    expect(reply.mock.calls).toEqual([
      [line('Mình đang xử lý…'), 'om_1:working'],
      [line('Có 3 issue')],
    ]);
  });

  it('takes one message at a time from a sender', async () => {
    run.mockReturnValueOnce(new Promise(() => undefined));
    await service.start(message);
    await service.start({ ...message, messageId: 'om_2' });
    expect(run).toHaveBeenCalledTimes(1);
    expect(reply).toHaveBeenCalledWith(line(expect.stringContaining('đợi mình')));
    await service.start({ ...message, messageId: 'om_3', senderOpenId: 'ou_9' });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('is free again after a turn, also after one that failed', async () => {
    run.mockRejectedValueOnce(new Error('bug'));
    await service.start(message);
    await settle();
    expect(reply).toHaveBeenLastCalledWith(line(expect.stringContaining('đang gặp lỗi')));
    await service.start({ ...message, messageId: 'om_2' });
    await settle();
    expect(reply).toHaveBeenLastCalledWith(line('Có 3 issue'));
  });

  it('falls back to the plain command when the AI is unavailable', async () => {
    run.mockResolvedValue({ ...ANSWER, status: 'unavailable' });
    await service.start(message);
    await settle();
    expect(runCommand).toHaveBeenCalledTimes(1);
    expect(reply).not.toHaveBeenCalled();

    runCommand.mockRejectedValue(new Error('unavailable'));
    await service.start(message);
    await settle();
    expect(reply).toHaveBeenCalledWith(line(expect.stringContaining('đang gặp lỗi')));
  });

  it('logs neither the message nor the token', async () => {
    written.length = 0;
    await service.start(message);
    await settle();
    run.mockRejectedValue(new Error('bug'));
    await service.start(message);
    await settle();
    expect(written).toHaveLength(2);
    expect(written.join('\n')).not.toMatch(/có gì|3 issue|secret/);
  });
});
