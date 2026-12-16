import test from 'node:test';
import assert from 'node:assert/strict';
import { createUndoState, undoEligibility, getUndoTarget } from '../src/undo.js';
import { RED, BLACK } from '../src/rules.js';

const move = (moveNumber, color) => ({ moveNumber, move: { color } });

test('双方初始各有三次成功悔棋与三次拒绝额度', () => {
  const state = createUndoState();
  assert.deepEqual(state.red, { used: 0, rejected: 0 });
  assert.deepEqual(state.black, { used: 0, rejected: 0 });
});

test('成功悔棋三次后不能继续申请', () => {
  const state = createUndoState();
  state.red.used = 3;
  const result = undoEligibility(state, RED, [move(1, RED)]);
  assert.equal(result.ok, false);
  assert.match(result.error, /三次悔棋次数已用完/);
});

test('被拒绝三次后禁止申请，即使仍有成功悔棋次数', () => {
  const state = createUndoState();
  state.black.rejected = 3;
  const result = undoEligibility(state, BLACK, [move(2, BLACK)]);
  assert.equal(result.ok, false);
  assert.match(result.error, /拒绝三次/);
});

test('没有本方可撤回的着法时不能申请', () => {
  const state = createUndoState();
  assert.equal(undoEligibility(state, RED, [move(1, BLACK)]).ok, false);
});

test('对方未应手时撤回一手，已应手时撤回双方两手', () => {
  const history = [move(1, RED), move(2, BLACK), move(3, RED), move(4, BLACK)];
  assert.deepEqual(getUndoTarget(history, 3, RED), { targetMoveNumber: 2, plies: 1 });
  assert.deepEqual(getUndoTarget(history, 4, RED), { targetMoveNumber: 2, plies: 2 });
  assert.deepEqual(getUndoTarget(history, 4, BLACK), { targetMoveNumber: 3, plies: 1 });
});
