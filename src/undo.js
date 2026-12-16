import { RED, BLACK } from './rules.js';

export function createUndoState() {
  return {
    [RED]: { used: 0, rejected: 0 },
    [BLACK]: { used: 0, rejected: 0 },
  };
}

export function undoEligibility(state, color, history) {
  if (state[color].used >= 3) return { ok: false, error: '本方三次悔棋次数已用完' };
  if (state[color].rejected >= 3) return { ok: false, error: '申请已被拒绝三次，无法继续申请悔棋' };
  if (!history.some(item => item.move.color === color)) return { ok: false, error: '本方还没有可以撤回的着法' };
  return { ok: true };
}

export function getUndoTarget(history, currentMoveNumber, requester) {
  const ownMove = [...history].reverse().find(item => item.move.color === requester);
  if (!ownMove) return null;
  const targetMoveNumber = ownMove.moveNumber - 1;
  return { targetMoveNumber, plies: currentMoveNumber - targetMoveNumber };
}
