import test from 'node:test';
import assert from 'node:assert/strict';
import { createClockState, advanceClock, completeClockMove, rewindClockIncrements, advancePause, CLOCK_CONFIG } from '../src/clock.js';
import { RED, BLACK } from '../src/rules.js';

test('初始双方各十分钟，单步三十秒', () => {
  const clock = createClockState();
  assert.equal(clock.red.remaining, 600000);
  assert.equal(clock.black.remaining, 600000);
  assert.equal(clock.turnRemaining, 30000);
});

test('只扣当前方时间，单步超时判对方获胜', () => {
  const clock = createClockState();
  advanceClock(clock, RED, 15000);
  assert.equal(clock.red.remaining, 585000);
  assert.equal(clock.black.remaining, 600000);
  assert.equal(advanceClock(clock, RED, 15000), BLACK);
});

test('总时耗尽同样判负且不会出现负数', () => {
  const clock = createClockState();
  clock.red.remaining = 1000;
  assert.equal(advanceClock(clock, RED, 1500), BLACK);
  assert.equal(clock.red.remaining, 0);
});

test('完成着法增加五秒并重置单步时间', () => {
  const clock = createClockState();
  advanceClock(clock, RED, 8000);
  completeClockMove(clock, RED);
  assert.equal(clock.red.remaining, 597000);
  assert.equal(clock.turnRemaining, CLOCK_CONFIG.turnMs);
});

test('悔棋扣除被撤销着法的加秒且至少保留一秒', () => {
  const clock = createClockState();
  clock.red.remaining = 3000;
  rewindClockIncrements(clock, [{ move: { color: RED } }, { move: { color: RED } }]);
  assert.equal(clock.red.remaining, 1000);
  assert.equal(clock.turnRemaining, CLOCK_CONFIG.turnMs);
});

test('暂停倒计时结束自动恢复', () => {
  const clock = createClockState();
  clock.paused = true;
  clock.pauseRemaining = 1000;
  assert.equal(advancePause(clock, 500), false);
  assert.equal(advancePause(clock, 500), true);
  assert.equal(clock.pauseRemaining, 0);
});
