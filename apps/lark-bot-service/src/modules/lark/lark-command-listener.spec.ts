import { ProjectGrpcService } from '@app/common';
import { Logger } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { LarkCommandListener } from './lark-command-listener';
import { AgentMessage, AgentTurnService } from '../agent/agent-turn.service';

const BOT = 'ou_bot';

// Both load ES modules that Jest cannot; only these values are needed here.
jest.mock('@app/common', () => ({}));
jest.mock('@app/core', () => ({
  MicroserviceName: {},
  MS_INJECTION_TOKEN: () => 'token',
}));

describe('LarkCommandListener messages', () => {
  const execute = jest.fn();
  const start = jest.fn();
  const larkReply = jest.fn();
  let configured: boolean;
  let workspaceIds: string[];

  beforeAll(() => Logger.overrideLogger(false));
  beforeEach(() => {
    jest.resetAllMocks();
    configured = true;
    workspaceIds = ['w1'];
    larkReply.mockResolvedValue({ code: 0 });
    start.mockResolvedValue(true);
    execute.mockReturnValue(
      of({ status: 'ok', issueIdentifier: 'CAP-1', issueTitle: 'Lỗi A' }),
    );
  });

  const receive = (text: string, senderType = 'user') => {
    const listener = new LarkCommandListener(
      { executeLarkCommand: execute } as unknown as ProjectGrpcService,
      { isConfigured: () => configured, start } as unknown as AgentTurnService,
    );
    const internals = listener as unknown as {
      connections: Map<string, unknown>;
      handleMessage(key: string, event: unknown): Promise<void>;
    };
    internals.connections.set('app', {
      client: { im: { v1: { message: { reply: larkReply } } } },
      socket: { getConnectionStatus: () => ({ state: 'connected' }) },
      botOpenId: BOT,
      workspacesByChat: new Map([['oc_1', workspaceIds]]),
    });
    expect(listener.getHealth()).toEqual({
      agentConfigured: configured,
      commandConnections: ['connected'],
    });
    return internals.handleMessage('app', {
      sender: { sender_id: { open_id: 'ou_1' }, sender_type: senderType },
      message: {
        message_id: 'om_1',
        chat_id: 'oc_1',
        message_type: 'text',
        content: JSON.stringify({ text }),
        mentions: [
          { key: '@_user_1', id: { open_id: BOT }, name: 'Bot' },
          { key: '@_user_2', id: { open_id: 'ou_2' }, name: 'Khôi' },
        ],
      },
    });
  };
  const replies = () =>
    larkReply.mock.calls.map(([{ data }]) => ({ uuid: data.uuid, text: data.content }));

  it('gives a message to the agent, commands included', async () => {
    await receive('@_user_1 tạo Lỗi A cho @_user_2');
    expect(start).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: 'w1',
        groupChatId: 'oc_1',
        messageId: 'om_1',
        senderOpenId: 'ou_1',
        text: 'tạo Lỗi A cho @_user_2',
        mentions: expect.arrayContaining([
          { key: '@_user_2', openId: 'ou_2', name: 'Khôi' },
        ]),
      }),
    );
    expect(execute).not.toHaveBeenCalled();
  });

  it('ignores apps and shows help for an empty mention', async () => {
    await receive('@_user_1 chào', 'app');
    expect(start).not.toHaveBeenCalled();
    await receive('@_user_1');
    expect(start).not.toHaveBeenCalled();
    expect(replies()[0].text).toContain('trợ lý AI');
  });

  it.each([
    ['there is no key', () => void (configured = false)],
    ['the workspace has it off', () => void start.mockResolvedValue(false)],
    ['the group has several workspaces', () => void (workspaceIds = ['w1', 'w2'])],
  ])('answers a question with the plain help when %s', async (_name, prepare) => {
    prepare();
    await receive('@_user_1 còn việc gì?');
    expect(replies()).toHaveLength(1);
    expect(replies()[0].text).toContain('hai lệnh');
    expect(replies()[0].text).not.toContain('trợ lý AI');
  });

  it('runs commands as before when the agent is off', async () => {
    start.mockResolvedValue(false);
    await receive('@_user_1 tạo Lỗi A');
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ messageId: 'om_1', action: 'create', title: 'Lỗi A' }),
    );
    expect(replies()).toEqual([{ uuid: 'om_1', text: expect.stringContaining('CAP-1') }]);
  });

  it('fails when PM is unreachable, so that Lark delivers the message again', async () => {
    start.mockRejectedValue(new Error('unavailable'));
    await expect(receive('@_user_1 chào')).rejects.toThrow('unavailable');
    start.mockResolvedValue(false);
    execute.mockReturnValue(throwError(() => new Error('unavailable')));
    await expect(receive('@_user_1 tạo Lỗi A')).rejects.toThrow('unavailable');
  });

  it('runs the command under its own id when the AI fails', async () => {
    await receive('@_user_1 tạo Lỗi A');
    const [agentMessage]: [AgentMessage] = start.mock.calls[0];
    await agentMessage.runCommand('Trợ lý AI đang không dùng được.');
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ messageId: 'om_1:command', title: 'Lỗi A' }),
    );
    expect(replies()[0].uuid).toBe('om_1');
  });

  it('says that the AI is unavailable when the text is no command', async () => {
    await receive('@_user_1 còn việc gì?');
    const [agentMessage]: [AgentMessage] = start.mock.calls[0];
    await agentMessage.runCommand('Trợ lý AI đang không dùng được.');
    expect(execute).not.toHaveBeenCalled();
    expect(replies()[0].text).toContain('không dùng được');
    agentMessage.reply([[{ tag: 'text', text: 'x' }]], 'om_1:working');
    expect(replies()[1].uuid).toBe('om_1:working');
  });
});
