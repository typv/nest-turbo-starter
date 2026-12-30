import {
  DEFAULT_AGENT_CONFIG,
  LarkAgentConfig,
} from '@app/common/lark-agent/agent-config';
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
  let config: LarkAgentConfig;

  beforeAll(() => Logger.overrideLogger(false));
  beforeEach(() => {
    steps = [];
    requests = [];
    ran = [];
    handler = () => done({ ok: true });
    connectError = undefined;
    config = DEFAULT_AGENT_CONFIG;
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
    runner.run({
      sessionKey,
      accessToken,
      text,
      config,
      messageId: 'om_1',
      systemPrompt: 'S',
    });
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

  describe('with settings', () => {
    const set = (overrides: Partial<LarkAgentConfig>) => {
      config = { ...DEFAULT_AGENT_CONFIG, ...overrides };
    };
    const followUp = (tool: string, instruction = 'x') => ({
      id: tool,
      tool,
      instruction,
      enabled: true,
    });

    it('does not run what is turned off, and says so whatever the model claims', async () => {
      set({ toolAccess: { issue_update: 'deny', issue_list: 'deny' } });
      steps = [
        use(['issue_list', {}], ['issue_update', { identifier: 'A-1' }]),
        say('Đã sửa xong.'),
      ];
      const { reports, held } = await send('sửa A-1');
      expect(ran).toEqual([]);
      expect(held).toEqual([]);
      // A read is not a change, so only the model is told.
      expect(reports).toMatchObject([
        { call: { tool: 'issue_update' }, result: { status: 'failed' } },
      ]);
      expect(reports[0].result.text).toContain('đã tắt');
      expectValid(requests[1]);
    });

    it('checks again when a held call is confirmed', async () => {
      steps = [
        use(
          ['issue_delete', { identifier: 'A-1' }],
          ['issue_manage_reaction', { action: 'explode' }],
        ),
        say(''),
      ];
      expect((await send('xoá A-1')).held).toHaveLength(2);
      set({ toolAccess: { issue_delete: 'deny' } });
      const { reports } = await send('đồng ý');
      expect(ran.map(({ tool }) => tool)).toEqual(['issue_manage_reaction']);
      expect(reports.map(({ result }) => result.status)).toEqual(['failed', 'done']);
    });

    it('holds a write that needs confirmation', async () => {
      set({ toolAccess: { issue_create: 'confirm' } });
      steps = [use(['issue_create', { title: 'A' }]), say('')];
      expect((await send('tạo A')).held).toHaveLength(1);
      expect(ran).toEqual([]);
      await send('ok');
      expect(ran).toHaveLength(1);
    });

    it('creates nothing while required fields are missing, however many are asked', async () => {
      set({ requiredFields: { issue_create: ['dueDate', 'priorityId'] } });
      const create = (n: number, args = {}): [string, unknown] => [
        'issue_create',
        { title: `Lỗi ${n}`, priorityId: 'low', ...args },
      ];
      steps = [
        use(create(1), create(2), create(3), create(4), create(5), create(6), create(7)),
        say('Hạn là khi nào?'),
      ];
      const outcome = await send('tạo 7 issue');
      expect(ran).toEqual([]);
      expect(outcome.held).toEqual([]);
      expect(outcome.reports).toHaveLength(7);
      expect(outcome.reports[0].result.text).toBe('Thiếu thông tin bắt buộc: hạn.');
      expect(toolTexts(requests[1])[0]).toContain('Ask the sender');

      steps = [use(create(1), create(1, { dueDate: '2026-12-31' })), say('Xong')];
      const retried = await send('tạo lỗi 1, hạn 31/12');
      expect(ran).toHaveLength(1);
      expect(retried.reports.map(({ result }) => result.status)).toEqual(['done']);
    });

    describe('follow-ups', () => {
      it('reminds the model once per message, after a long result too', async () => {
        set({ followUps: [followUp('issue_create')] });
        handler = () => ({ status: 'done', text: 'x'.repeat(30_000), data: {} });
        steps = [
          use(['issue_create', { title: 'A' }], ['issue_create', { title: 'B' }]),
          use(['issue_create', { title: 'C' }]),
          say('Xong'),
        ];
        await send('tạo A và B');
        const texts = toolTexts(requests[2]);
        expect(texts[0]).toMatch(/\[Hệ thống: làm tiếp .*"Tạo issue"\.\]$/);
        expect(texts.filter((text) => String(text).includes('Hệ thống'))).toHaveLength(1);

        steps = [use(['issue_create', { title: 'D' }]), say('Xong')];
        await send('tạo D');
        expect(toolTexts(requests[4]).at(-1)).toContain('Hệ thống');
      });

      it.each(['failed', 'unsure'] as const)(
        'is silent when a call %s',
        async (status) => {
          set({ followUps: [followUp('issue_create')] });
          handler = () => ({ status, text: 'no' });
          steps = [use(['issue_create', { title: 'A' }]), say('Lỗi')];
          await send('tạo A');
          expect(toolTexts(requests[1])[0]).not.toContain('Hệ thống');
        },
      );

      it('goes on after a confirmed call, still under the same rules', async () => {
        set({
          followUps: [followUp('issue_delete'), followUp('issue_create')],
          toolAccess: { issue_create: 'deny' },
        });
        steps = [use(['issue_delete', { identifier: 'A-1' }]), say('')];
        await send('xoá A-1');
        steps = [
          use(['issue_update', { identifier: 'A-2' }], ['issue_create', { title: 'B' }]),
          say('Đã ghi lại ở A-2.'),
        ];
        const outcome = await send('đồng ý');
        expect(ran.map(({ tool }) => tool)).toEqual(['issue_delete', 'issue_update']);
        expect(
          outcome.reports.map(({ call, result }) => [call.tool, result.status]),
        ).toEqual([
          ['issue_delete', 'done'],
          ['issue_update', 'done'],
          ['issue_create', 'failed'],
        ]);
        expect(outcome.text).toContain('đã xác nhận');
        expect(outcome.text).toContain('Đã ghi lại ở A-2.');
        expect(requests[2].at(-1).content).toMatch(/confirmed[\s\S]*làm tiếp/);
      });

      it('still reports the confirmed call when the AI fails afterwards', async () => {
        set({ followUps: [followUp('issue_delete')] });
        steps = [use(['issue_delete', { identifier: 'A-1' }]), say('')];
        await send('xoá A-1');
        steps = [new Error('Connection error.')];
        const outcome = await send('đồng ý');
        expect(outcome).toMatchObject({
          status: 'done',
          reports: [{ result: { status: 'done' } }],
        });
        expect(outcome.text).toContain('chưa chạy');
      });
    });

    describe('topic', () => {
      const topic = { enabled: true, scope: 'Dự án', refusal: 'Mình chỉ hỗ trợ dự án.' };
      const isGuard = (messages: ModelRequest['messages']) =>
        String(messages[0].content).includes('IN or OUT');

      it('answers an unrelated message with the refusal, and forgets it', async () => {
        set({ topic });
        steps = [say('OUT')];
        connectError = new Error('must not connect');
        expect(await send('kể chuyện cười')).toMatchObject({
          status: 'done',
          text: 'Mình chỉ hỗ trợ dự án.',
          reports: [],
        });
        connectError = undefined;
        steps = [say('IN'), say('Có 3 issue.')];
        expect((await send('có mấy issue?')).text).toBe('Có 3 issue.');
        expect(requests[2]).toEqual([
          { role: 'system', content: 'S' },
          { role: 'user', content: 'có mấy issue?' },
        ]);
      });

      it.each([say('IN'), say(''), say('OUT of scope? No.'), new Error('timeout')])(
        'lets the message through on %j',
        async (step) => {
          set({ topic });
          steps = [step, say('Đây')];
          expect((await send('hỏi')).text).toBe('Đây');
        },
      );

      it('shows the guard what was said before, but no results of tools', async () => {
        steps = [use(['issue_list', {}]), say('CAP-1 và CAP-2.')];
        handler = () => done({ secret: 'dữ liệu PM' });
        await send('có issue nào?');
        set({ topic });
        steps = [say('IN'), say('CAP-2 đang làm.')];
        await send('còn cái thứ hai?');
        const asked = String(requests[2].at(-1).content);
        expect(isGuard(requests[2])).toBe(true);
        expect(asked).toContain('có issue nào?');
        expect(asked).toContain('CAP-1 và CAP-2.');
        expect(asked).not.toContain('dữ liệu PM');
      });

      it('does not question an answer to a pending confirmation', async () => {
        steps = [use(['issue_delete', { identifier: 'A-1' }]), say('')];
        await send('xoá A-1');
        set({ topic });
        await send('đồng ý');
        expect(ran).toHaveLength(1);
        expect(requests.some(isGuard)).toBe(false);
      });

      it('drops pending calls before a refusal, and says so', async () => {
        steps = [use(['issue_delete', { identifier: 'A-1' }]), say('')];
        await send('xoá A-1');
        set({ topic });
        steps = [say('OUT')];
        const { text } = await send('kể chuyện cười');
        expect(text).toMatch(/đã được bỏ[\s\S]*Mình chỉ hỗ trợ dự án\./);
        steps = [say('IN'), say('Không có gì chờ.')];
        await send('ok');
        expect(ran).toEqual([]);
      });

      it('asks nothing extra while the limit is off', async () => {
        steps = [say('Chào bạn')];
        await send('chào');
        expect(requests).toHaveLength(1);
      });
    });
  });
});
