import test from 'node:test';
import assert from 'node:assert/strict';
import { ArenaScene } from '../src/scene.js';

test('进入棋局开启棋盘交互，返回首页关闭', () => {
  const scene = {
    container: { clientWidth: 1280 },
    camera: { position: { set() {} } },
    controls: { target: { set() {} }, update() {} },
    captureCameraBase() {},
    interactive: false,
  };
  ArenaScene.prototype.setHome.call(scene, false);
  assert.equal(scene.interactive, true);
  ArenaScene.prototype.setHome.call(scene, true);
  assert.equal(scene.interactive, false);
});
