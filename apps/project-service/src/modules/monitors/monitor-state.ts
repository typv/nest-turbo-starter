import type { MonitorStatus } from '../../data-access';

export const FAILURES_UNTIL_DOWN = 3;
/** Checks further apart than this were interrupted, so failures do not add up. */
const MAX_GAP_MS = 5 * 60_000;

export interface MonitorState {
  status: MonitorStatus;
  failureStreak: number;
  failingSince: Date | null;
}

export type MonitorTransition = 'down' | 'recovered' | null;

/** State after one check. A server is down only after several failures in a row. */
export function nextMonitorState(
  current: MonitorState & { lastCheckedAt: Date | null },
  check: { at: Date; failed: boolean },
): { state: MonitorState; transition: MonitorTransition } {
  if (!check.failed) {
    return {
      state: { status: 'up', failureStreak: 0, failingSince: null },
      transition: current.status === 'down' ? 'recovered' : null,
    };
  }

  const interrupted =
    current.status !== 'down' &&
    current.lastCheckedAt !== null &&
    check.at.getTime() - current.lastCheckedAt.getTime() > MAX_GAP_MS;
  const failureStreak = (interrupted ? 0 : current.failureStreak) + 1;
  const failingSince = (interrupted ? null : current.failingSince) ?? check.at;
  const goesDown = current.status !== 'down' && failureStreak >= FAILURES_UNTIL_DOWN;
  return {
    state: { status: goesDown ? 'down' : current.status, failureStreak, failingSince },
    transition: goesDown ? 'down' : null,
  };
}
