import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { AgentSessionStore, sessionKey } from './agent-session-store';

const MINUTE = 60_000;
const KEY = sessionKey('chat', 'ou_1');
const HELD = [{ tool: 'issue_delete', args: { identifier: 'A-1' }, destructive: true }];
const turn = (text: string): ChatCompletionMessageParam[] => [
  { role: 'user', content: text },
  { role: 'assistant', content: `re: ${text}` },
];

describe('AgentSessionStore', () => {
  let store: AgentSessionStore;

  beforeEach(() => {
    jest.useFakeTimers();
    store = new AgentSessionStore();
  });
  afterEach(() => jest.useRealTimers());

  it('keeps the last ten turns, whole', () => {
    for (let i = 1; i <= 12; i += 1) store.addTurn(KEY, turn(`${i}`), new Map(), []);
    expect(store.history(KEY)).toHaveLength(20);
    expect(store.history(KEY)[0]).toEqual({ role: 'user', content: '3' });
  });

  it('drops whole old turns when the history gets too long', () => {
    store.addTurn(KEY, turn('a'.repeat(150_000)), new Map(), []);
    store.addTurn(KEY, turn('b'.repeat(150_000)), new Map(), []);
    expect(store.history(KEY)).toHaveLength(2);
    store.addTurn(KEY, turn('c'.repeat(300_000)), new Map(), []);
    expect(store.history(KEY)).toEqual([]);
  });

  it('forgets a sender after 30 minutes without a message', () => {
    store.addTurn(KEY, turn('hi'), new Map([['p1', 'Web']]), []);
    jest.advanceTimersByTime(29 * MINUTE);
    expect(store.history(KEY)).toHaveLength(2);
    expect(store.names(KEY).get('p1')).toBe('Web');
    jest.advanceTimersByTime(MINUTE);
    expect(store.history(KEY)).toEqual([]);
    expect(store.names(KEY).size).toBe(0);
  });

  it('holds calls for 10 minutes, for that sender in that chat only', () => {
    store.addTurn(KEY, turn('xoá'), new Map(), HELD);
    expect(store.pendingCalls(KEY)).toEqual(HELD);
    expect(store.pendingCalls(sessionKey('chat', 'ou_2'))).toBeUndefined();
    expect(store.pendingCalls(sessionKey('other', 'ou_1'))).toBeUndefined();
    jest.advanceTimersByTime(10 * MINUTE);
    expect(store.pendingCalls(KEY)).toBeUndefined();
    expect(store.history(KEY)).toHaveLength(2);
  });

  it('delivers a note once, with the next turn', () => {
    store.addTurn(KEY, turn('xoá'), new Map(), HELD);
    store.dropPending(KEY, 'dropped');
    expect(store.pendingCalls(KEY)).toBeUndefined();
    expect(store.note(KEY)).toBe('dropped');
    store.addTurn(KEY, turn('tiếp'), new Map(), []);
    expect(store.note(KEY)).toBeUndefined();
  });

  it('keeps a limited number of senders, the most recent ones', () => {
    for (let i = 0; i <= 500; i += 1) store.addTurn(`${i}`, turn('hi'), new Map(), []);
    expect(store.history('0')).toEqual([]);
    expect(store.history('1')).toHaveLength(2);
    expect(store.history('500')).toHaveLength(2);
  });
});
