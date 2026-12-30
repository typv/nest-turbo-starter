import { type MonitorState, nextMonitorState } from './monitor-state';

const at = (minute: number) => new Date(Date.UTC(2027, 0, 1, 8, minute));

/** Feeds checks one after another; `true` is a success. */
function play(checks: [minute: number, ok: boolean][]) {
  let state: MonitorState & { lastCheckedAt: Date | null } = {
    status: 'pending',
    failureStreak: 0,
    failingSince: null,
    lastCheckedAt: null,
  };
  const transitions = checks.map(([minute, ok]) => {
    const next = nextMonitorState(state, { at: at(minute), failed: !ok });
    state = { ...next.state, lastCheckedAt: at(minute) };
    return next.transition;
  });
  return { state, transitions };
}

describe('nextMonitorState', () => {
  it('goes down on the third failure in a row, since the first one', () => {
    const { state, transitions } = play([
      [0, true],
      [1, false],
      [2, false],
      [3, false],
    ]);
    expect(transitions).toEqual([null, null, null, 'down']);
    expect(state).toMatchObject({ status: 'down', failingSince: at(1) });
  });

  it('ignores one or two failures', () => {
    const { state, transitions } = play([
      [0, true],
      [1, false],
      [2, false],
      [3, true],
      [4, false],
      [5, false],
    ]);
    expect(transitions).toEqual([null, null, null, null, null, null]);
    expect(state.status).toBe('up');
  });

  it('reports an outage and its end once', () => {
    const { state, transitions } = play([
      [0, false],
      [1, false],
      [2, false],
      [3, false],
      [4, false],
      [5, true],
      [6, true],
    ]);
    expect(transitions).toEqual([null, null, 'down', null, null, 'recovered', null]);
    expect(state).toEqual({
      status: 'up',
      failureStreak: 0,
      failingSince: null,
      lastCheckedAt: at(6),
    });
  });

  it('does not add up failures from before and after a gap in the checks', () => {
    const { state, transitions } = play([
      [0, true],
      [1, false],
      [2, false],
      [50, false],
    ]);
    expect(transitions[3]).toBeNull();
    expect(state).toMatchObject({ failureStreak: 1, failingSince: at(50) });
  });

  it('keeps an outage open across a gap in the checks', () => {
    const { transitions } = play([
      [0, false],
      [1, false],
      [2, false],
      [40, false],
      [59, true],
    ]);
    expect(transitions).toEqual([null, null, 'down', null, 'recovered']);
  });
});
