import { getLegalMoves, applyMove, RED, BLACK } from './rules.js';

export const AI_LEVELS = [
  { depth: 1, randomness: 0.55, timeMs: 60, delayMs: 650 },
  { depth: 1, randomness: 0.28, timeMs: 100, delayMs: 550 },
  { depth: 2, randomness: 0.18, timeMs: 170, delayMs: 500 },
  { depth: 2, randomness: 0.08, timeMs: 260, delayMs: 450 },
  { depth: 3, randomness: 0.03, timeMs: 400, delayMs: 400 },
  { depth: 3, randomness: 0, timeMs: 650, delayMs: 350 },
];

const PIECE_VALUES = {
  general: 100000,
  chariot: 900,
  cannon: 500,
  horse: 400,
  elephant: 210,
  advisor: 210,
  soldier: 100,
};
const MATE_SCORE = 10000000;

function getMoves(game) {
  return game.pieces.filter(piece => piece.color === game.turn).flatMap(piece =>
    getLegalMoves(piece, game.pieces).map(move => ({ ...move, pieceId: piece.id })),
  );
}

function evaluateGame(game, perspective) {
  let score = 0;
  for (const piece of game.pieces) {
    let value = PIECE_VALUES[piece.type];
    if (piece.type === 'soldier') {
      const advance = piece.color === RED ? 6 - piece.row : piece.row - 3;
      value += advance * 13;
      if ((piece.color === RED && piece.row <= 4) || (piece.color === BLACK && piece.row >= 5)) value += 18;
    }
    if (piece.type === 'horse' || piece.type === 'cannon') {
      value += Math.max(0, 7 - Math.abs(4 - piece.col) - Math.abs(4.5 - piece.row)) * 3;
    }
    score += piece.color === perspective ? value : -value;
  }
  if (game.check) score += game.turn === perspective ? -65 : 65;
  return score;
}

function search(game, depth, alpha, beta, perspective, deadline) {
  if (game.winner) return game.winner === perspective ? MATE_SCORE : -MATE_SCORE;
  if (depth === 0 || performance.now() >= deadline) {
    return evaluateGame(game, perspective) * (game.turn === perspective ? 1 : -1);
  }
  const moves = getMoves(game);
  if (!moves.length) return game.turn === perspective ? -MATE_SCORE : MATE_SCORE;
  let best = -MATE_SCORE;
  for (const move of moves) {
    const next = applyMove(game, move.pieceId, move.row, move.col).game;
    const score = -search(next, depth - 1, -beta, -alpha, perspective, deadline);
    best = Math.max(best, score);
    alpha = Math.max(alpha, score);
    if (alpha >= beta || performance.now() >= deadline) break;
  }
  return best;
}

export function chooseAiMoveSync(game, rankIndex = 0, { random = Math.random } = {}) {
  const config = AI_LEVELS[Math.max(0, Math.min(AI_LEVELS.length - 1, rankIndex))];
  const moves = getMoves(game);
  if (!moves.length) return null;
  const deadline = performance.now() + config.timeMs;
  const scored = moves.map(move => {
    const next = applyMove(game, move.pieceId, move.row, move.col).game;
    return { ...move, score: -search(next, config.depth - 1, -MATE_SCORE, MATE_SCORE, game.turn, deadline) };
  });
  scored.sort((a, b) => b.score - a.score);
  if (random() < config.randomness) return moves[Math.floor(random() * moves.length)];
  const choices = config.randomness > 0 ? Math.min(3, scored.length) : 1;
  return scored[Math.floor(random() * choices)];
}

export async function chooseAiMove(game, rankIndex = 0) {
  const config = AI_LEVELS[Math.max(0, Math.min(AI_LEVELS.length - 1, rankIndex))];
  await new Promise(resolve => setTimeout(resolve, config.delayMs));
  if (typeof Worker !== 'function') return chooseAiMoveSync(game, rankIndex);
  let worker;
  try {
    worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
  } catch {
    return chooseAiMoveSync(game, rankIndex);
  }
  return new Promise(resolve => {
    let settled = false;
    const finish = move => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      worker.terminate();
      resolve(move);
    };
    const fallback = () => finish(chooseAiMoveSync(game, rankIndex));
    const timeout = setTimeout(fallback, config.timeMs + 2000);
    worker.onmessage = event => finish(event.data);
    worker.onerror = fallback;
    worker.onmessageerror = fallback;
    worker.postMessage({ game, rankIndex });
  });
}
