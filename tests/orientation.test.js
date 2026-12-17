import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

function createOrientationContext() {
  const elements = Object.fromEntries(['.topbar', '#scene-wrap', '#home-screen', '#game-screen', '#modal-root'].map(selector => [selector, { inert: false }]));
  const context = vm.createContext({
    mode: 'online',
    game: { winner: null },
    phoneLandscapeQuery: { matches: false, addEventListener() {} },
    voiceGate: { locked: false },
    pendingUndo: null,
    undoWaiting: false,
    pendingPause: null,
    pauseWaiting: false,
    room: { connected: true },
    scene: { intro: null },
    $: selector => elements[selector],
  });
  vm.runInContext(source.match(/function clockBlocked\(\) \{[\s\S]*?\n\}/)[0], context);
  vm.runInContext(source.match(/function updateOrientationUI\(\) \{[\s\S]*?phoneLandscapeQuery.addEventListener/)[0], context);
  return { context, elements };
}

test('横屏提示时暂停棋钟并禁用操作，竖屏恢复', () => {
  const { context, elements } = createOrientationContext();
  context.phoneLandscapeQuery.matches = true;
  assert.equal(context.clockBlocked(), true);
  context.updateOrientationUI();
  assert.ok(Object.values(elements).every(element => element.inert));
  context.phoneLandscapeQuery.matches = false;
  assert.equal(context.clockBlocked(), false);
  context.updateOrientationUI();
  assert.ok(Object.values(elements).every(element => !element.inert));
  context.scene.intro = {};
  assert.equal(context.clockBlocked(), true);
  context.scene.intro = null;
  assert.equal(context.clockBlocked(), false);
});
