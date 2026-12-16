export const RED = 'red';
export const BLACK = 'black';
export const ROWS = 10;
export const COLS = 9;

export const PIECE_NAMES = {
  general: { red: '帅', black: '将' },
  advisor: { red: '仕', black: '士' },
  elephant: { red: '相', black: '象' },
  horse: { red: '马', black: '馬' },
  chariot: { red: '车', black: '車' },
  cannon: { red: '炮', black: '砲' },
  soldier: { red: '兵', black: '卒' },
};

export const TYPE_NAMES = {
  general: '将帅', advisor: '谋士', elephant: '战象', horse: '骏马',
  chariot: '战车', cannon: '火炮', soldier: '士卒',
};

const backRank = ['chariot', 'horse', 'elephant', 'advisor', 'general', 'advisor', 'elephant', 'horse', 'chariot'];
const inside = (row, col) => row >= 0 && row < ROWS && col >= 0 && col < COLS;
const at = (pieces, row, col) => pieces.find(p => p.row === row && p.col === col);
const other = color => color === RED ? BLACK : RED;

export function createInitialPieces() {
  const pieces = [];
  let id = 0;
  for (const color of [BLACK, RED]) {
    const home = color === BLACK ? 0 : 9;
    const soldierRow = color === BLACK ? 3 : 6;
    const cannonRow = color === BLACK ? 2 : 7;
    backRank.forEach((type, col) => pieces.push({ id: `${color[0]}${id++}`, type, color, row: home, col }));
    for (const col of [1, 7]) pieces.push({ id: `${color[0]}${id++}`, type: 'cannon', color, row: cannonRow, col });
    for (const col of [0, 2, 4, 6, 8]) pieces.push({ id: `${color[0]}${id++}`, type: 'soldier', color, row: soldierRow, col });
  }
  return pieces;
}

function pushMove(moves, pieces, piece, row, col) {
  if (!inside(row, col)) return false;
  const target = at(pieces, row, col);
  if (!target || target.color !== piece.color) moves.push({ row, col, capturedId: target?.id });
  return !target;
}

function rayMoves(moves, pieces, piece, dr, dc, cannon = false) {
  let row = piece.row + dr;
  let col = piece.col + dc;
  let screen = false;
  while (inside(row, col)) {
    const target = at(pieces, row, col);
    if (!cannon) {
      if (!pushMove(moves, pieces, piece, row, col)) break;
    } else if (!screen) {
      if (!target) moves.push({ row, col });
      else screen = true;
    } else if (target) {
      if (target.color !== piece.color) moves.push({ row, col, capturedId: target.id });
      break;
    }
    row += dr;
    col += dc;
  }
}

export function getPseudoMoves(piece, pieces) {
  const moves = [];
  const { row, col, color, type } = piece;
  if (type === 'general') {
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = row + dr, c = col + dc;
      const inPalace = c >= 3 && c <= 5 && (color === RED ? r >= 7 && r <= 9 : r >= 0 && r <= 2);
      if (inPalace) pushMove(moves, pieces, piece, r, c);
    }
    for (const dr of [-1, 1]) {
      let r = row + dr;
      while (inside(r, col)) {
        const target = at(pieces, r, col);
        if (target) {
          if (target.type === 'general' && target.color !== color) moves.push({ row: r, col, capturedId: target.id });
          break;
        }
        r += dr;
      }
    }
  } else if (type === 'advisor') {
    for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const r = row + dr, c = col + dc;
      if (c >= 3 && c <= 5 && (color === RED ? r >= 7 && r <= 9 : r >= 0 && r <= 2)) pushMove(moves, pieces, piece, r, c);
    }
  } else if (type === 'elephant') {
    for (const [dr, dc] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
      const r = row + dr, c = col + dc;
      const ownSide = color === RED ? r >= 5 : r <= 4;
      if (ownSide && !at(pieces, row + dr / 2, col + dc / 2)) pushMove(moves, pieces, piece, r, c);
    }
  } else if (type === 'horse') {
    const jumps = [
      [-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0],
      [-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1],
    ];
    for (const [dr, dc, lr, lc] of jumps) {
      if (!at(pieces, row + lr, col + lc)) pushMove(moves, pieces, piece, row + dr, col + dc);
    }
  } else if (type === 'chariot' || type === 'cannon') {
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) rayMoves(moves, pieces, piece, dr, dc, type === 'cannon');
  } else if (type === 'soldier') {
    const forward = color === RED ? -1 : 1;
    pushMove(moves, pieces, piece, row + forward, col);
    const crossed = color === RED ? row <= 4 : row >= 5;
    if (crossed) {
      pushMove(moves, pieces, piece, row, col - 1);
      pushMove(moves, pieces, piece, row, col + 1);
    }
  }
  return moves;
}

export function movePieces(pieces, pieceId, row, col) {
  const moving = pieces.find(p => p.id === pieceId);
  if (!moving) throw new Error('棋子不存在');
  const captured = at(pieces, row, col);
  return {
    pieces: pieces.filter(p => p.id !== captured?.id).map(p => p.id === pieceId ? { ...p, row, col } : { ...p }),
    captured: captured || null,
    moving,
  };
}

export function isInCheck(color, pieces) {
  const general = pieces.find(p => p.color === color && p.type === 'general');
  if (!general) return true;
  return pieces.some(p => p.color !== color && getPseudoMoves(p, pieces).some(m => m.row === general.row && m.col === general.col));
}

export function getLegalMoves(piece, pieces) {
  if (!piece) return [];
  return getPseudoMoves(piece, pieces).filter(move => {
    const next = movePieces(pieces, piece.id, move.row, move.col).pieces;
    return !isInCheck(piece.color, next);
  });
}

export function createGame() {
  return { pieces: createInitialPieces(), turn: RED, moveNumber: 0, lastMove: null, winner: null, check: false };
}

export function getGameStatus(game) {
  const redGeneral = game.pieces.some(p => p.color === RED && p.type === 'general');
  const blackGeneral = game.pieces.some(p => p.color === BLACK && p.type === 'general');
  if (!redGeneral || !blackGeneral) return { winner: redGeneral ? RED : BLACK, check: true, reason: '将帅被击败' };
  const check = isInCheck(game.turn, game.pieces);
  const hasMove = game.pieces.some(p => p.color === game.turn && getLegalMoves(p, game.pieces).length > 0);
  if (!hasMove) return { winner: other(game.turn), check, reason: check ? '将死' : '困毙' };
  return { winner: null, check, reason: null };
}

export function applyMove(game, pieceId, row, col) {
  if (game.winner) return { ok: false, error: '本局已经结束' };
  const piece = game.pieces.find(p => p.id === pieceId);
  if (!piece || piece.color !== game.turn) return { ok: false, error: '还没轮到这枚棋子' };
  if (!getLegalMoves(piece, game.pieces).some(m => m.row === row && m.col === col)) return { ok: false, error: '此处不符合行棋规则' };
  const result = movePieces(game.pieces, pieceId, row, col);
  const next = {
    pieces: result.pieces,
    turn: other(game.turn),
    moveNumber: game.moveNumber + 1,
    lastMove: { pieceId, from: { row: piece.row, col: piece.col }, row, col, color: piece.color, type: piece.type, captured: result.captured },
    winner: null,
    check: false,
  };
  const status = getGameStatus(next);
  next.winner = status.winner;
  next.check = status.check;
  return { ok: true, game: next, captured: result.captured, status };
}

export function findPiece(game, row, col) {
  return at(game.pieces, row, col);
}

export function opposite(color) {
  return other(color);
}
