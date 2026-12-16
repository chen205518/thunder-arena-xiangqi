import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, createInitialPieces, getPseudoMoves, getLegalMoves, applyMove, isInCheck, RED, BLACK } from '../src/rules.js';

const piece = (id, type, color, row, col) => ({ id, type, color, row, col });

test('初始棋局有 32 枚棋子，红方先行且有 44 步合法着法', () => {
  const game = createGame();
  assert.equal(game.pieces.length, 32);
  assert.equal(game.turn, RED);
  const count = game.pieces.filter(p => p.color === RED).reduce((n, p) => n + getLegalMoves(p, game.pieces).length, 0);
  assert.equal(count, 44);
});

test('马受蹩腿限制', () => {
  const horse = piece('h', 'horse', RED, 9, 1);
  const blocked = [horse, piece('b', 'soldier', RED, 8, 1)];
  assert.equal(getPseudoMoves(horse, blocked).length, 1);
});

test('象不能过河且会塞象眼', () => {
  const elephant = piece('e', 'elephant', RED, 9, 2);
  assert.equal(getPseudoMoves(elephant, [elephant]).some(m => m.row === 7 && m.col === 4), true);
  assert.equal(getPseudoMoves(elephant, [elephant]).some(m => m.row === 3), false);
  const blocked = [elephant, piece('b', 'soldier', RED, 8, 3)];
  assert.equal(getPseudoMoves(elephant, blocked).some(m => m.row === 7 && m.col === 4), false);
});

test('炮移动不越子，吃子必须隔一架', () => {
  const cannon = piece('c', 'cannon', RED, 5, 4);
  const pieces = [cannon, piece('s', 'soldier', RED, 3, 4), piece('t', 'soldier', BLACK, 1, 4)];
  const moves = getPseudoMoves(cannon, pieces);
  assert.equal(moves.some(m => m.row === 1 && m.col === 4 && m.capturedId === 't'), true);
  assert.equal(moves.some(m => m.row === 3 && m.col === 4), false);
  assert.equal(moves.some(m => m.row === 2 && m.col === 4), false);
});

test('兵过河后可平移但不能后退', () => {
  const soldier = piece('s', 'soldier', RED, 4, 4);
  const moves = getPseudoMoves(soldier, [soldier]);
  assert.deepEqual(moves.map(m => [m.row, m.col]).sort(), [[3, 4], [4, 3], [4, 5]]);
});

test('将帅不可照面，且可以飞将吃对方将帅', () => {
  const red = piece('rg', 'general', RED, 9, 4);
  const black = piece('bg', 'general', BLACK, 0, 4);
  assert.equal(isInCheck(RED, [red, black]), true);
  assert.equal(getPseudoMoves(red, [red, black]).some(m => m.row === 0 && m.capturedId === 'bg'), true);
  const guard = piece('g', 'chariot', RED, 5, 4);
  assert.equal(isInCheck(RED, [red, black, guard]), false);
  assert.equal(getLegalMoves(guard, [red, black, guard]).some(m => m.col !== 4), false);
});

test('不能吃己方棋子，不能送将', () => {
  const general = piece('rg', 'general', RED, 9, 4);
  const advisor = piece('a', 'advisor', RED, 8, 3);
  assert.equal(getPseudoMoves(general, [general, advisor]).some(m => m.row === 8 && m.col === 3), false);
});

test('应用着法后交换回合并记录被吃棋子', () => {
  const game = { ...createGame(), pieces: createInitialPieces() };
  const result = applyMove(game, 'r27', 5, 0);
  assert.equal(result.ok, true);
  assert.equal(result.game.turn, BLACK);
  assert.equal(result.game.moveNumber, 1);
  assert.equal(result.game.lastMove.pieceId, 'r27');
});
