export const RANK_NAMES = ['新手', '初段', '中段', '高阶', '顶级', '宗师'];
export const STARS_PER_RANK = 3;
const STORAGE_KEY = 'thunder-arena-ranked-v1';

export function createRankRecord() {
  return { rankIndex: 0, stars: 0, wins: 0, losses: 0 };
}

export function updateRankRecord(record, won) {
  const next = { ...record };
  if (won) {
    next.wins += 1;
    next.stars += 1;
    if (next.stars >= STARS_PER_RANK && next.rankIndex < RANK_NAMES.length - 1) {
      next.rankIndex += 1;
      next.stars = 0;
    }
  } else {
    next.losses += 1;
    if (next.stars > 0) next.stars -= 1;
    else if (next.rankIndex > 0) {
      next.rankIndex -= 1;
      next.stars = STARS_PER_RANK - 1;
    }
  }
  next.stars = Math.min(STARS_PER_RANK, Math.max(0, next.stars));
  return next;
}

export function loadRankRecord() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || !Number.isInteger(saved.rankIndex)) return createRankRecord();
    return {
      rankIndex: Math.max(0, Math.min(RANK_NAMES.length - 1, saved.rankIndex)),
      stars: Math.max(0, Math.min(STARS_PER_RANK, saved.stars || 0)),
      wins: Math.max(0, saved.wins || 0),
      losses: Math.max(0, saved.losses || 0),
    };
  } catch {
    return createRankRecord();
  }
}

export function saveRankRecord(record) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(record)); } catch {}
}

export function rankStars(record) {
  return Array.from({ length: STARS_PER_RANK }, (_, index) => index < record.stars);
}
