import test from 'node:test';
import assert from 'node:assert/strict';
import { ArenaScene } from '../src/scene.js';
import { BLACK } from '../src/rules.js';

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

test('手机端首页、对局和黑方镜头均使用适配视野', () => {
  const positions = [];
  const targets = [];
  const scene = {
    container: { clientWidth: 393 },
    camera: { position: { set(...args) { positions.push(args); } } },
    controls: { target: { set(...args) { targets.push(args); } }, update() {} },
    captureCameraBase() {},
  };
  ArenaScene.prototype.setHome.call(scene, true);
  assert.deepEqual(positions[0], [0, 24, 26]);
  assert.deepEqual(targets[0], [0, 0, -0.8]);
  ArenaScene.prototype.setHome.call(scene, false);
  assert.deepEqual(positions[1], [0, 21, 20]);
  ArenaScene.prototype.flip.call(scene, BLACK);
  assert.deepEqual(positions[2], [0, 21, -20]);
});

test('桌面首页、对局和黑方镜头保持原有视野', () => {
  const positions = [];
  const targets = [];
  const scene = {
    container: { clientWidth: 1280 },
    camera: { position: { set(...args) { positions.push(args); } } },
    controls: { target: { set(...args) { targets.push(args); } }, update() {} },
    captureCameraBase() {},
  };
  ArenaScene.prototype.setHome.call(scene, true);
  assert.deepEqual(positions[0], [10, 14, 18.5]);
  assert.deepEqual(targets[0], [-3.8, 0, 0]);
  ArenaScene.prototype.setHome.call(scene, false);
  assert.deepEqual(positions[1], [0, 15.5, 15.5]);
  ArenaScene.prototype.flip.call(scene, BLACK);
  assert.deepEqual(positions[2], [0, 15.5, -15.5]);
});
