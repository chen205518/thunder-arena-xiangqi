import test from 'node:test';
import assert from 'node:assert/strict';
import { createRankRecord, updateRankRecord, RANK_NAMES } from '../src/rank.js';

test('新手赢三场升初段，星级清零', () => {
  let record = createRankRecord();
  record = updateRankRecord(record, true);
  record = updateRankRecord(record, true);
  record = updateRankRecord(record, true);
  assert.equal(RANK_NAMES[record.rankIndex], '初段');
  assert.equal(record.stars, 0);
  assert.equal(record.wins, 3);
});

test('初段零星输一场降回新手并保留两星', () => {
  let record = { rankIndex: 1, stars: 0, wins: 3, losses: 0 };
  record = updateRankRecord(record, false);
  assert.equal(RANK_NAMES[record.rankIndex], '新手');
  assert.equal(record.stars, 2);
});

test('新手零星继续输不会降出段位或出现负星', () => {
  let record = createRankRecord();
  record = updateRankRecord(record, false);
  assert.equal(record.rankIndex, 0);
  assert.equal(record.stars, 0);
  assert.equal(record.losses, 1);
});

test('宗师胜利不会继续升段，星级封顶', () => {
  let record = { rankIndex: 5, stars: 2, wins: 20, losses: 3 };
  record = updateRankRecord(record, true);
  assert.equal(RANK_NAMES[record.rankIndex], '宗师');
  assert.equal(record.stars, 3);
});
