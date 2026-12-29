import { Logger } from '@nestjs/common';
import { AgentModelClient, ModelRequest } from './agent-model-client';
import { AgentCall } from './agent-policy';
import { AgentRunner } from './agent-runner';
import { AgentSessionStore } from './agent-session-store';
import { AgentToolsClient, ToolResult } from './agent-tools';

type Step = Record<string, unknown> | Error;
type Handler = (call: AgentCall) => ToolResult | Promise<ToolResult>;

const DESTRUCTIVE = new Set(['issue_delete']);
const done = (data: unknown): ToolResult => ({
  status: 'done',
  text: JSON.stringify(data),
  data,
});
const say = (content: string) => ({ role: 'assistant', content });
let nextId = 0;
const use = (...calls: [tool: string, args: unknown][]) => ({
  role: 'assistant',
  content: null,
  tool_calls: calls.map(([name, args]) => ({
    id: `call_${(nextId += 1)}`,
    type: 'function',
    function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) },
  })),
});

describe('AgentRunner', () => {
  let steps: Step[];
  let requests: ModelRequest['messages'][];
  let ran: { token: string; tool: string; args: Record<string, unknown> }[];
  let handler: Handler;
  let connectError: Error | undefined;
  let runner: AgentRunner;

  beforeAll(() => Logger.overrideLogger(false));
  beforeEach(() => {
    steps = [];
    requests = [];
    ran = [];
    handler = () => done({ ok: true });
    connectError = undefined;
    const model = {
      complete: async ({ messages, signal }: ModelRequest) => {
        signal.throwIfAborted();
        requests.push(messages);
        const step = steps.shift();
        if (!step) throw new Error('unexpected model call');
        if (step instanceof Error) throw step;
        return { message: step, promptTokens: 1, completionTokens: 1 };
      },
    } as unknown as AgentModelClient;
    const names = ['issue_list', 'issue_get', 'issue_create', 'issue_update'].concat(
      'issue_delete',
      'issue_manage_reaction',
    );
    const tools = {
      connect: async (token: string) => {
        if (connectError) throw connectError;
        return {
          list: async () =>
            names.map((name) => ({
              name,
              destructive: DESTRUCTIVE.has(name),
              definition: { type: 'function', function: { name } },
            })),
          call: async (call: AgentCall) => {
            ran.push({ token, tool: call.tool, args: call.args });
            return handler(call);
          },
          close: async () => undefined,
        };
      },
    } as unknown as AgentToolsClient;
    runner = new AgentRunner(model, tools, new AgentSessionStore());
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const send = (text: string, { sessionKey = 'khoi', accessToken = 'token-1' } = {}) =>
    runner.run({ sessionKey, accessToken, text, messageId: 'om_1', systemPrompt: 'S' });
  const toolTexts = (messages: ModelRequest['messages']) =>
    messages.flatMap((message) => (message.role === 'tool' ? [message.content] : []));
  /** Providers refuse a history in which a tool call has no result, or the other way round. */
  const expectValid = (messages: ModelRequest['messages']) => {
    const called = messages.flatMap((message) =>
      message.role === 'assistant' ? (message.tool_calls ?? []).map(({ id }) => id) : [],
    );
    const answered = messages.flatMap((message) =>
      message.role === 'tool' ? [message.tool_call_id] : [],
    );
    expect(answered).toEqual(called);
  };

  it('answers without tools', async () => {
    steps = [say('Chào bạn')];
    expect(await send('chào')).toMatchObject({
      status: 'done',
      text: 'Chào bạn',
      reports: [],
      held: [],
    });
    expect(requests[0]).toEqual([
      { role: 'system', content: 'S' },
      { role: 'user', content: 'chào' },
    ]);
  });

  it('works in several steps and reports what was changed', async () => {
    steps = [
      use(['issue_list', { search: 'login' }]),
      use(['issue_update', { identifier: 'CAP-1', priorityId: 'high' }]),
      say('Đã nâng ưu tiên.'),
    ];
    handler = ({ tool }) =>
      tool === 'issue_list'
        ? done([{ id: 'u1', identifier: 'CAP-1', title: 'Login' }])
        : done({ identifier: 'CAP-1' });
    const outcome = await send('nâng ưu tiên lỗi login');
    expect(outcome.text).toBe('Đã nâng ưu tiên.');
    expect(outcome.reports.map(({ call }) => call.tool)).toEqual(['issue_update']);
    expect(outcome.names.get('CAP-1')).toBe('CAP-1 — Login');
    expect(ran.map(({ token }) => token)).toEqual(['token-1', 'token-1']);
    expectValid(requests[2]);
  });

  it('reads together and writes in order, answering every call', async () => {
    let reading = 0;
    let mostReading = 0;
    let writing = 0;
    handler = async ({ tool, args }) => {
      const isRead = tool === 'issue_get';
      if (isRead) reading += 1;
      else writing += 1;
      mostReading = Math.max(mostReading, reading);
      expect(writing).toBeLessThanOrEqual(1);
      await new Promise((resolve) => {
        setTimeout(resolve, 5);
      });
      if (isRead) reading -= 1;
      else writing -= 1;
      return done({ seen: args.identifier });
    };
    steps = [
      use(
        ['issue_update', { identifier: 'A-1' }],
        ['issue_get', { identifier: 'A-2' }],
        ['issue_update', { identifier: 'A-3' }],
        ['issue_get', { identifier: 'A-4' }],
      ),
      say('Xong'),
    ];
    const outcome = await send('sửa');
    expect(mostReading).toBe(2);
    expect(outcome.reports.map(({ call }) => call.args.identifier)).toEqual([
      'A-1',
      'A-3',
    ]);
    expect(toolTexts(requests[1])).toEqual([
      '{"seen":"A-1"}',
      '{"seen":"A-2"}',
      '{"seen":"A-3"}',
      '{"seen":"A-4"}',
    ]);
    expectValid(requests[1]);
  });

  it('gives tool errors, bad arguments and unknown tools back to the model', async () => {
    steps = [
      use(
        ['issue_update', { identifier: 'A-1' }],
        ['issue_update', '{"identifier":'],
        ['issue_update', '[1]'],
        ['workspace_create', { name: 'x' }],
      ),
      say('Bạn không có quyền sửa A-1.'),
    ];
    handler = () => ({ status: 'failed', text: 'Forbidden' });
    const outcome = await send('sửa A-1');
    expect(outcome).toMatchObject({
      status: 'done',
      reports: [{ result: { status: 'failed', text: 'Forbidden' } }],
      held: [],
    });
    expect(ran).toHaveLength(1);
    expect(toolTexts(requests[1])).toEqual([
      'Forbidden',
      expect.stringContaining('not valid JSON'),
      expect.stringContaining('must be a JSON object'),
      'Unknown tool.',
    ]);
  });

  it('reports a refused change even if the model says it is done', async () => {
    const update = (identifier: string, statusId: string) =>
      use(['issue_update', { identifier, statusId }]);
    steps = [
      update('A-1', 'wrong'),
      update('A-1', 'done'),
      update('A-2', 'wrong'),
      say('Xong hết rồi nhé.'),
    ];
    handler = ({ args }) =>
      args.statusId === 'done'
        ? done({ ok: true })
        : { status: 'failed', text: 'Unknown status' };
    const { reports } = await send('chuyển A-1 và A-2 sang done');
    expect(
      reports.map(({ call, result }) => [call.args.identifier, result.status]),
    ).toEqual([
      ['A-1', 'done'],
      ['A-2', 'failed'],
    ]);
  });

  it('stops after eight model calls and leaves a usable history', async () => {
    steps = Array.from({ length: 8 }, () => use(['issue_list', {}]));
    const outcome = await send('tìm mãi');
    expect(outcome.status).toBe('done');
    expect(outcome.text).toContain('quá nhiều bước');
    expect(requests).toHaveLength(8);
    expect(ran).toHaveLength(7);
    steps = [say('Tiếp')];
    await send('tiếp');
    expectValid(requests[8]);
  });

  it('sends reasoning_content back in the next request and the next turn', async () => {
    const thinking = {
      ...use(['issue_list', {}]),
      reasoning_content: 'Cần danh sách issue.',
    };
    const answer = { ...say('Có 0 issue.'), reasoning_content: 'Danh sách rỗng.' };
    steps = [thinking, answer, say('Không có gì')];
    await send('có issue nào?');
    await send('chắc chưa?');
    expect(requests[1]).toContain(thinking);
    expect(requests[2]).toContain(thinking);
    expect(requests[2]).toContain(answer);
    expect(requests[2].at(-1)).toEqual({ role: 'user', content: 'chắc chưa?' });
  });

  describe('confirmation', () => {
    const hold = async () => {
      steps = [
        use(['issue_delete', { identifier: 'CAP-1', confirm: true }]),
        say('Chờ bạn xác nhận.'),
      ];
      const outcome = await send('xoá CAP-1');
      steps = [];
      return outcome;
    };

    it('holds a deletion, whatever the model claims about confirming', async () => {
      const outcome = await hold();
      expect(ran).toEqual([]);
      expect(outcome.held).toEqual([
        { tool: 'issue_delete', args: { identifier: 'CAP-1' }, destructive: true },
      ]);
      expect(toolTexts(requests[1])[0]).toContain('Not executed');
      expectValid(requests[1]);
    });

    it('runs exactly the held calls, with the new token and without the model', async () => {
      await hold();
      const outcome = await send('Đồng ý', { accessToken: 'token-2' });
      expect(ran).toEqual([
        { token: 'token-2', tool: 'issue_delete', args: { identifier: 'CAP-1' } },
      ]);
      expect(requests).toHaveLength(2);
      expect(outcome.reports).toHaveLength(1);

      // Said again, it is an ordinary message: nothing is pending any more.
      steps = [say('Không còn gì chờ xác nhận.')];
      await send('đồng ý');
      expect(ran).toHaveLength(1);
      expect(requests[2].at(-1).content).toMatch(/confirmed.*CAP-1.*done[\s\S]*đồng ý$/);
      expectValid(requests[2]);
    });

    it('reports each confirmed call that fails and goes on', async () => {
      steps = [
        use(
          ['issue_delete', { identifier: 'A-1' }],
          ['issue_delete', { identifier: 'A-2' }],
        ),
        say(''),
      ];
      expect((await send('xoá cả hai')).text).toBe('');
      handler = ({ args }) =>
        args.identifier === 'A-1' ? { status: 'failed', text: 'Forbidden' } : done({});
      const { reports } = await send('ok');
      expect(reports.map(({ result }) => result.status)).toEqual(['failed', 'done']);
    });

    it('drops the calls on huỷ', async () => {
      await hold();
      expect((await send('huỷ')).text).toContain('Đã huỷ');
      steps = [say('Không có gì chờ')];
      await send('ok');
      expect(ran).toEqual([]);
      expect(requests[2].at(-1).content).toContain('never ran');
    });

    it('drops the calls when the sender goes on with something else', async () => {
      await hold();
      steps = [say('CAP-2 đang làm. Bạn muốn xem thêm không?'), say('Đây')];
      expect((await send('CAP-2 sao rồi?')).text).toContain('đã được bỏ');
      await send('ok');
      expect(ran).toEqual([]);
    });

    it('lets nobody else confirm', async () => {
      await hold();
      steps = [say('Bạn muốn đồng ý việc gì?')];
      await send('đồng ý', { sessionKey: 'hieu' });
      expect(ran).toEqual([]);
      expect(requests[2]).toHaveLength(2);
      await send('đồng ý');
      expect(ran).toHaveLength(1);
    });

    it('does not run them after ten minutes', async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      await hold();
      jest.advanceTimersByTime(10 * 60_000);
      steps = [say('Yêu cầu đã hết hạn')];
      await send('đồng ý');
      expect(ran).toEqual([]);
    });

    it('keeps them when PM cannot be reached to run them', async () => {
      await hold();
      connectError = new Error('ECONNREFUSED');
      expect((await send('ok')).text).toContain('chưa thao tác nào chạy');
      connectError = undefined;
      await send('ok');
      expect(ran).toHaveLength(1);
    });

    it('holds every write after the fifth of a turn', async () => {
      const update = (n: number): [string, unknown] => [
        'issue_update',
        { identifier: `A-${n}` },
      ];
      steps = [
        use(update(1), update(2), update(3), update(4)),
        use(update(5), update(6), update(7), update(7)),
        use(update(8), ['issue_list', {}]),
        say('Còn lại chờ bạn.'),
      ];
      const outcome = await send('sửa hết');
      expect(outcome.reports).toHaveLength(5);
      expect(outcome.held.map(({ args }) => args.identifier)).toEqual([
        'A-6',
        'A-7',
        'A-8',
      ]);
      await send('ok');
      expect(ran.filter(({ tool }) => tool === 'issue_update')).toHaveLength(8);
    });
  });

  describe('when the AI fails', () => {
    it('is unavailable if nothing was changed', async () => {
      steps = [use(['issue_list', {}]), new Error('Connection error.')];
      expect((await send('tạo Lỗi A')).status).toBe('unavailable');
      connectError = new Error('ECONNREFUSED');
      expect((await send('tạo Lỗi A')).status).toBe('unavailable');
    });

    it('is unavailable if the only write was refused', async () => {
      handler = () => ({ status: 'failed', text: 'Forbidden' });
      steps = [use(['issue_create', { title: 'A' }]), new Error('Connection error.')];
      expect((await send('tạo Lỗi A')).status).toBe('unavailable');
    });

    it.each(['done', 'unsure'] as const)('reports a write that is %s', async (status) => {
      handler = () => ({ status, text: '' });
      steps = [use(['issue_create', { title: 'A' }]), new Error('Connection error.')];
      const outcome = await send('tạo Lỗi A');
      expect(outcome).toMatchObject({
        status: 'done',
        reports: [{ result: { status } }],
      });
      expect(outcome.text).toContain('gặp lỗi giữa chừng');
      steps = [say('Đã có')];
      await send('tiếp');
      expectValid(requests.at(-1));
    });

    it('stops when the time is up, without starting another write', async () => {
      const time = new AbortController();
      jest.spyOn(AbortSignal, 'timeout').mockReturnValue(time.signal);
      handler = () => {
        time.abort();
        return done({});
      };
      steps = [
        use(
          ['issue_update', { identifier: 'A-1' }],
          ['issue_update', { identifier: 'A-2' }],
        ),
      ];
      const outcome = await send('sửa');
      expect(ran).toHaveLength(1);
      expect(outcome.reports.map(({ result }) => result)).toMatchObject([
        { status: 'done' },
        { status: 'failed', text: 'Not executed: out of time.' },
      ]);
      expect(AbortSignal.timeout).toHaveBeenCalledWith(90_000);
    });
  });
});
