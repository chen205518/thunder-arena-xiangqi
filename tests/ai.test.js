import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_LEVELS, chooseAiMoveSync } from '../src/ai.js';
import { applyMove, createGame, getLegalMoves, RED, BLACK } from '../src/rules.js';

const piece = (id, type, color, row, col) => ({ id, type, color, row, col });

test('六段 AI 的搜索深度和时间预算递增，随机失误率递减', () => {
  assert.equal(AI_LEVELS.length, 6);
  for (let index = 1; index < AI_LEVELS.length; index += 1) {
    assert.ok(AI_LEVELS[index].depth >= AI_LEVELS[index - 1].depth);
    assert.ok(AI_LEVELS[index].timeMs > AI_LEVELS[index - 1].timeMs);
    assert.ok(AI_LEVELS[index].randomness < AI_LEVELS[index - 1].randomness);
  }
  assert.equal(AI_LEVELS[5].randomness, 0);
});

for (let rankIndex = 0; rankIndex < AI_LEVELS.length; rankIndex += 1) {
  test(`第 ${rankIndex + 1} 段 AI 返回合法着法且不修改当前棋局`, () => {
    const game = { ...createGame(), turn: BLACK };
    const before = structuredClone(game);
    const move = chooseAiMoveSync(game, rankIndex, { random: () => 0 });
    assert.ok(move);
    assert.deepEqual(game, before);
    const moving = game.pieces.find(item => item.id === move.pieceId);
    assert.equal(moving.color, BLACK);
    assert.ok(getLegalMoves(moving, game.pieces).some(item => item.row === move.row && item.col === move.col));
    assert.equal(applyMove(game, move.pieceId, move.row, move.col).ok, true);
  });
}

test('没有合法着法时返回 null', () => {
  const game = {
    ...createGame(),
    turn: BLACK,
    pieces: [
      piece('bg', 'general', BLACK, 0, 4),
      piece('rg', 'general', RED, 9, 4),
      piece('r1', 'chariot', RED, 5, 4),
      piece('r2', 'chariot', RED, 5, 3),
      piece('r3', 'chariot', RED, 5, 5),
    ],
  };
  assert.equal(chooseAiMoveSync(game, 5, { random: () => 0 }), null);
});

test('宗师 AI 优先用炮隔子吃高价值战车', () => {
  const game = {
    ...createGame(),
    turn: BLACK,
    pieces: [
      piece('bg', 'general', BLACK, 0, 4),
      piece('rg', 'general', RED, 9, 4),
      piece('bc', 'cannon', BLACK, 1, 1),
      piece('rs', 'soldier', RED, 1, 3),
      piece('blocker', 'soldier', RED, 4, 4),
      piece('rr', 'chariot', RED, 1, 4),
    ],
  };
  const move = chooseAiMoveSync(game, 5, { random: () => 0 });
  assert.equal(move.pieceId, 'bc');
  assert.equal(move.row, 1);
  assert.equal(move.col, 4);
  assert.equal(move.capturedId, 'rr');
});
