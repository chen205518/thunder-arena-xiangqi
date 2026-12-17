import test from 'node:test';
import assert from 'node:assert/strict';
import { ArenaScene } from '../src/scene.js';
import { Vector3 } from 'three';
import { BLACK, RED } from '../src/rules.js';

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

test('推镜平滑进入正式机位，结束只回调一次并恢复交互', () => {
  let completions = 0;
  let baseCaptured = false;
  const scene = {
    container: { clientWidth: 393 },
    camera: { position: new Vector3(0, 24, 26) },
    controls: { target: new Vector3(0, 0, -0.8), update() {} },
    captureCameraBase() { baseCaptured = true; },
    interactive: true,
  };
  ArenaScene.prototype.startIntro.call(scene, RED, () => { completions += 1; });
  assert.equal(scene.interactive, false);
  assert.equal(scene.intro.duration, 1100);
  const start = scene.intro.start;
  assert.equal(ArenaScene.prototype.updateIntro.call(scene, start + 550), true);
  assert.ok(scene.camera.position.y < 24 && scene.camera.position.y > 21);
  assert.ok(scene.camera.position.z < 26 && scene.camera.position.z > 20);
  assert.ok(Math.abs(scene.controls.target.z) < 0.8);
  assert.equal(completions, 0);
  ArenaScene.prototype.updateIntro.call(scene, start + 1100);
  assert.deepEqual(scene.camera.position.toArray(), [0, 21, 20]);
  assert.deepEqual(scene.controls.target.toArray(), [0, 0, 0.4]);
  assert.equal(scene.intro, null);
  assert.equal(scene.interactive, true);
  assert.equal(baseCaptured, true);
  assert.equal(completions, 1);
  assert.equal(ArenaScene.prototype.updateIntro.call(scene, start + 1600), false);
  assert.equal(completions, 1);
});

test('推镜支持黑方视角，返回首页会取消未完成的推镜', () => {
  const scene = {
    container: { clientWidth: 1280 },
    camera: { position: new Vector3(10, 14, 18.5) },
    controls: { target: new Vector3(-3.8, 0, 0), update() {} },
    captureCameraBase() {},
    interactive: true,
  };
  ArenaScene.prototype.startIntro.call(scene, BLACK);
  const start = scene.intro.start;
  ArenaScene.prototype.updateIntro.call(scene, start + 1100);
  assert.deepEqual(scene.camera.position.toArray(), [0, 15.5, -15.5]);
  ArenaScene.prototype.startIntro.call(scene, RED);
  ArenaScene.prototype.setHome.call(scene, true);
  assert.equal(scene.intro, null);
  assert.equal(scene.interactive, false);
});
