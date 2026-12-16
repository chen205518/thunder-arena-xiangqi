import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceGate } from '../src/voice-gate.js';

test('吃子语音锁定回合，只有对应播放结束事件可以解锁', () => {
  const gate = new VoiceGate();
  assert.equal(gate.locked, false);
  gate.lock(4, '语音播放中');
  assert.equal(gate.locked, true);
  assert.equal(gate.release(3), false);
  assert.equal(gate.locked, true);
  assert.equal(gate.release(4), true);
  assert.equal(gate.locked, false);
});

test('取消录音或权限失败可以立即放行', () => {
  const gate = new VoiceGate();
  gate.lock(7, '等待录音');
  assert.equal(gate.release(7), true);
  assert.equal(gate.locked, false);
});

test('重开棋局会清除门禁，旧语音事件不会影响新棋局', () => {
  const gate = new VoiceGate();
  gate.lock(8, '旧语音');
  gate.reset();
  gate.lock(1, '新棋局语音');
  assert.equal(gate.release(8), false);
  assert.equal(gate.locked, true);
  assert.equal(gate.moveNumber, 1);
});
