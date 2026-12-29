import { Injectable } from '@nestjs/common';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { AgentCall } from './agent-policy';

const MAX_TURNS = 10;
const SESSION_TTL_MS = 30 * 60_000;
const CONFIRMATION_TTL_MS = 10 * 60_000;
const MAX_SESSIONS = 500;
const MAX_HISTORY_CHARS = 400_000;
const MAX_NAMES = 500;

/** Names of PM items by id or issue identifier, to show readable text instead of ids. */
export type Names = ReadonlyMap<string, string>;

interface Session {
  /** The messages of each turn. A turn is kept or dropped whole, or the history is invalid. */
  turns: readonly (readonly ChatCompletionMessageParam[])[];
  names: Names;
  pending?: { calls: readonly AgentCall[]; expiresAt: number };
  /** What happened outside the model since its last turn, told to it with the next message. */
  note?: string;
  expiresAt: number;
}

const EMPTY: Omit<Session, 'expiresAt'> = { turns: [], names: new Map() };

/** Memory of one sender in one chat; never shared, because members differ in access. */
export function sessionKey(chatId: string, senderOpenId: string): string {
  return JSON.stringify([chatId, senderOpenId]);
}

/** Kept in memory only: after a restart nothing is pending, so nothing can be confirmed. */
@Injectable()
export class AgentSessionStore {
  private readonly sessions = new Map<string, Session>();

  history(key: string): ChatCompletionMessageParam[] {
    return this.find(key).turns.flat();
  }

  names(key: string): Names {
    return this.find(key).names;
  }

  note(key: string): string | undefined {
    return this.find(key).note;
  }

  pendingCalls(key: string): readonly AgentCall[] | undefined {
    const { pending } = this.find(key);
    return pending && pending.expiresAt > Date.now() ? pending.calls : undefined;
  }

  /** Ends a turn of the model: replaces what was pending and forgets the delivered note. */
  addTurn(
    key: string,
    messages: readonly ChatCompletionMessageParam[],
    names: Names,
    held: readonly AgentCall[],
  ): void {
    const session = this.find(key);
    this.save(key, {
      turns: trimTurns([...session.turns, messages]),
      names: new Map([...session.names, ...names].slice(-MAX_NAMES)),
      pending: held.length
        ? { calls: held, expiresAt: Date.now() + CONFIRMATION_TTL_MS }
        : undefined,
    });
  }

  /** Forgets the pending calls, so that they can never run (again). */
  dropPending(key: string, note: string): void {
    this.save(key, { ...this.find(key), pending: undefined, note });
  }

  private find(key: string): Omit<Session, 'expiresAt'> {
    const session = this.sessions.get(key);
    return session && session.expiresAt > Date.now() ? session : EMPTY;
  }

  private save(key: string, session: Omit<Session, 'expiresAt'>): void {
    const now = Date.now();
    for (const [oldKey, { expiresAt }] of this.sessions) {
      if (expiresAt <= now) this.sessions.delete(oldKey);
    }
    // Deleted first, so that the map stays ordered from the least recently used.
    this.sessions.delete(key);
    this.sessions.set(key, { ...session, expiresAt: now + SESSION_TTL_MS });
    if (this.sessions.size > MAX_SESSIONS) {
      this.sessions.delete(this.sessions.keys().next().value);
    }
  }
}

function trimTurns(turns: Session['turns']): Session['turns'] {
  const recent = turns.slice(-MAX_TURNS);
  const sizes = recent.map((turn) => JSON.stringify(turn).length);
  const firstKept = recent.findIndex(
    (_turn, index) =>
      sizes.slice(index).reduce((sum, size) => sum + size, 0) <= MAX_HISTORY_CHARS,
  );
  return firstKept === -1 ? [] : recent.slice(firstKept);
}
