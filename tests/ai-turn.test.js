import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { RED, BLACK } from '../src/rules.js';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const functions = source.slice(source.indexOf('function isAiGame'), source.indexOf('let modalDismissible'));

function createContext() {
  const calls = [];
  const resolvers = [];
  const committed = [];
  const context = vm.createContext({
    mode: 'local',
    gameVariant: 'normal',
    localPractice: false,
    game: { turn: BLACK, winner: null, moveNumber: 1 },
    rankRecord: { rankIndex: 0 },
    scene: { intro: null },
    aiTurnToken: 0,
    aiThinking: false,
    RED,
    BLACK,
    structuredClone,
    console,
    setTimeout() {},
    clockBlocked: () => false,
    chooseAiMove(game) {
      calls.push(game.moveNumber);
      return new Promise(resolve => resolvers.push(resolve));
    },
    commitMove(...args) { committed.push(args); return true; },
    updateUI() {},
    showResult() {},
    toast() {},
  });
  vm.runInContext(functions, context);
  return { context, calls, resolvers, committed };
}

test('AI 回合只启动一次搜索，返回后执行合法着法', async () => {
  const { context, calls, resolvers, committed } = createContext();
  const pending = context.scheduleAiTurn();
  context.scheduleAiTurn();
  assert.equal(calls.length, 1);
  assert.equal(context.aiThinking, true);
  resolvers[0]({ pieceId: 'b27', row: 4, col: 0 });
  await pending;
  assert.deepEqual(committed, [['b27', 4, 0]]);
  assert.equal(context.aiThinking, false);
});

test('退出或悔棋使旧 AI 结果失效，不能覆盖当前棋局', async () => {
  const { context, calls, resolvers, committed } = createContext();
  const pending = context.scheduleAiTurn();
  context.cancelAiTurn();
  context.game = { turn: RED, winner: null, moveNumber: 0 };
  resolvers[0]({ pieceId: 'b27', row: 4, col: 0 });
  await pending;
  assert.equal(calls.length, 1);
  assert.equal(committed.length, 0);
  assert.equal(context.aiThinking, false);
});

test('推镜、暂停和非人机模式不会触发 AI', async () => {
  const { context, calls } = createContext();
  context.clockBlocked = () => true;
  await context.scheduleAiTurn();
  context.clockBlocked = () => false;
  context.gameVariant = 'voice';
  await context.scheduleAiTurn();
  assert.equal(calls.length, 0);
});

test('本地双人练习不会触发 AI', async () => {
  const { context, calls } = createContext();
  assert.equal(context.isAiGame(), true);
  context.localPractice = true;
  assert.equal(context.isAiGame(), false);
  await context.scheduleAiTurn();
  assert.equal(calls.length, 0);
});
