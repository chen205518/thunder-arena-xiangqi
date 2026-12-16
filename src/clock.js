import { opposite } from './rules.js';

export const CLOCK_CONFIG = {
  initialMs: 10 * 60 * 1000,
  incrementMs: 5000,
  turnMs: 30000,
  pauseMs: 60000,
};

export function createClockState() {
  return {
    red: { remaining: CLOCK_CONFIG.initialMs },
    black: { remaining: CLOCK_CONFIG.initialMs },
    turnRemaining: CLOCK_CONFIG.turnMs,
    paused: false,
    pauseRemaining: 0,
    pauseUsed: { red: 0, black: 0 },
  };
}

export function advanceClock(state, color, elapsedMs) {
  const elapsed = Math.max(0, elapsedMs);
  state[color].remaining = Math.max(0, state[color].remaining - elapsed);
  state.turnRemaining = Math.max(0, state.turnRemaining - elapsed);
  if (state[color].remaining === 0 || state.turnRemaining === 0) return opposite(color);
  return null;
}

export function completeClockMove(state, color) {
  state[color].remaining += CLOCK_CONFIG.incrementMs;
  state.turnRemaining = CLOCK_CONFIG.turnMs;
}

export function rewindClockIncrements(state, moves) {
  for (const { move } of moves) {
    state[move.color].remaining = Math.max(1000, state[move.color].remaining - CLOCK_CONFIG.incrementMs);
  }
  state.turnRemaining = CLOCK_CONFIG.turnMs;
}

export function advancePause(state, elapsedMs) {
  state.pauseRemaining = Math.max(0, state.pauseRemaining - Math.max(0, elapsedMs));
  return state.pauseRemaining === 0;
}
