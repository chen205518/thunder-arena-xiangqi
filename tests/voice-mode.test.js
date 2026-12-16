import test from 'node:test';
import assert from 'node:assert/strict';
import { getVoiceOwnerAfterMove, canUseLiveMicrophone } from '../src/voice-mode.js';
import { RED, BLACK } from '../src/rules.js';

test('首次吃子方获得麦权，普通走棋不改变麦权', () => {
  let owner = getVoiceOwnerAfterMove(null, { color: RED, captured: { id: 'b1' } });
  assert.equal(owner, RED);
  owner = getVoiceOwnerAfterMove(owner, { color: BLACK, captured: null });
  assert.equal(owner, RED);
});

test('对方吃子后实时麦权切换，同方连续吃子保持麦权', () => {
  let owner = getVoiceOwnerAfterMove(null, { color: RED, captured: { id: 'b1' } });
  owner = getVoiceOwnerAfterMove(owner, { color: BLACK, captured: { id: 'r1' } });
  assert.equal(owner, BLACK);
  owner = getVoiceOwnerAfterMove(owner, { color: BLACK, captured: { id: 'r2' } });
  assert.equal(owner, BLACK);
  owner = getVoiceOwnerAfterMove(owner, { color: RED, captured: { id: 'b2' } });
  assert.equal(owner, RED);
});

test('只有 PRO 模式的当前麦权方可以发送实时麦克风', () => {
  assert.equal(canUseLiveMicrophone('pro', RED, RED), true);
  assert.equal(canUseLiveMicrophone('pro', RED, BLACK), false);
  assert.equal(canUseLiveMicrophone('voice', RED, RED), false);
  assert.equal(canUseLiveMicrophone('normal', RED, RED), false);
});
