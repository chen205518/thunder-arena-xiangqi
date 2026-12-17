import test from 'node:test';
import assert from 'node:assert/strict';
import { ArenaScene } from '../src/scene.js';
import { Vector2, Vector3 } from 'three';
import { BLACK, RED } from '../src/rules.js';

test('进入棋局开启棋盘交互，返回首页关闭', () => {
  const scene = {
    container: { clientWidth: 1280, clientHeight: 800 },
    camera: { position: { set() {} } },
    controls: { target: { set() {} }, update() {} },
    captureCameraBase() {},
    getViewportRect: ArenaScene.prototype.getViewportRect,
    applyViewport(rect) { this.viewportRect = { ...rect }; },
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
    container: { clientWidth: 393, clientHeight: 852 },
    camera: { position: { set(...args) { positions.push(args); } } },
    controls: { target: { set(...args) { targets.push(args); } }, update() {} },
    captureCameraBase() {},
    getViewportRect: ArenaScene.prototype.getViewportRect,
    applyViewport(rect) { this.viewportRect = { ...rect }; },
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
    container: { clientWidth: 1280, clientHeight: 800 },
    camera: { position: { set(...args) { positions.push(args); } } },
    controls: { target: { set(...args) { targets.push(args); } }, update() {} },
    captureCameraBase() {},
    getViewportRect: ArenaScene.prototype.getViewportRect,
    applyViewport(rect) { this.viewportRect = { ...rect }; },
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
    container: { clientWidth: 393, clientHeight: 852 },
    camera: { position: new Vector3(0, 24, 26) },
    controls: { target: new Vector3(0, 0, -0.8), update() {} },
    captureCameraBase() { baseCaptured = true; },
    getViewportRect: ArenaScene.prototype.getViewportRect,
    applyViewport(rect) { this.viewportRect = { ...rect }; },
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
    container: { clientWidth: 1280, clientHeight: 800 },
    camera: { position: new Vector3(10, 14, 18.5) },
    controls: { target: new Vector3(-3.8, 0, 0), update() {} },
    captureCameraBase() {},
    getViewportRect: ArenaScene.prototype.getViewportRect,
    applyViewport(rect) { this.viewportRect = { ...rect }; },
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

test('推镜只改变内部视口，不重设画布尺寸', () => {
  const viewports = [];
  let resizeCalls = 0;
  const scene = {
    container: { clientWidth: 393, clientHeight: 852 },
    canvasWidth: 393,
    canvasHeight: 852,
    camera: { position: new Vector3(0, 24, 26), aspect: 1, updateProjectionMatrix() {} },
    controls: { target: new Vector3(0, 0, -0.8), update() {} },
    renderer: {
      setViewport(...args) { viewports.push(args); },
      setScissor() {},
      setScissorTest() {},
      setSize() { resizeCalls += 1; },
    },
    getViewportRect: ArenaScene.prototype.getViewportRect,
    applyViewport: ArenaScene.prototype.applyViewport,
    captureCameraBase() {},
    interactive: false,
  };
  ArenaScene.prototype.setHome.call(scene, true);
  ArenaScene.prototype.resize.call(scene);
  ArenaScene.prototype.startIntro.call(scene, RED);
  const start = scene.intro.start;
  ArenaScene.prototype.updateIntro.call(scene, start + 550);
  assert.ok(Math.abs(viewports.at(-1)[1] - 49.44) < 0.001);
  assert.equal(resizeCalls, 0);
  ArenaScene.prototype.updateIntro.call(scene, start + 1100);
  assert.deepEqual(viewports.at(-1), [0, 150, 393, 638]);
  assert.deepEqual(scene.viewportRect, { x: 0, y: 64, width: 393, height: 638 });
  assert.equal(resizeCalls, 0);
});

test('内部视口与桌面和手机布局一致', () => {
  const mobile = { container: { clientWidth: 393, clientHeight: 852 } };
  assert.deepEqual(ArenaScene.prototype.getViewportRect.call(mobile, false), { x: 0, y: 64, width: 393, height: 638 });
  const desktop = { container: { clientWidth: 1280, clientHeight: 800 } };
  assert.deepEqual(ArenaScene.prototype.getViewportRect.call(desktop, false), { x: 0, y: 64, width: 1000, height: 736 });
  const compact = { container: { clientWidth: 1100, clientHeight: 500 } };
  assert.deepEqual(ArenaScene.prototype.getViewportRect.call(compact, false), { x: 0, y: 52, width: 890, height: 448 });
});

test('棋盘点击使用内部视口坐标并忽略视口外触点', () => {
  const scene = {
    viewportRect: { x: 0, y: 64, width: 393, height: 638 },
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 393, height: 852 }) } },
    pointer: new Vector2(),
  };
  const inside = ArenaScene.prototype.setPointerFromEvent.call(scene, { clientX: 206.5, clientY: 403 });
  assert.equal(inside, true);
  assert.ok(Math.abs(scene.pointer.x) < 1e-10);
  assert.ok(Math.abs(scene.pointer.y) < 1e-10);
  assert.equal(ArenaScene.prototype.setPointerFromEvent.call(scene, { clientX: 5, clientY: 5 }), false);
});

test('指针按下和松开后命中正确的棋盘格子，推镜期间不响应', () => {
  const listeners = {};
  const moves = [];
  const scene = {
    viewportRect: { x: 0, y: 64, width: 393, height: 638 },
    setPointerFromEvent: ArenaScene.prototype.setPointerFromEvent,
    pointer: new Vector2(),
    camera: {},
    boardPlane: {},
    interactive: true,
    intro: null,
    cameraDragging: false,
    renderer: {
      domElement: {
        addEventListener(type, listener) { listeners[type] = listener; },
        setPointerCapture() {},
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 393, height: 852 }),
      },
    },
    raycaster: {
      setFromCamera() {},
      ray: { intersectPlane(plane, point) { point.set(0, 0.27, 0.525); return point; } },
    },
    onSquareClick(row, col) { moves.push([row, col]); },
  };
  ArenaScene.prototype.bindPointer.call(scene);
  listeners.pointerdown({ clientX: 200, clientY: 400, pointerId: 1 });
  listeners.pointerup({ clientX: 200, clientY: 400 });
  assert.deepEqual(moves, [[5, 4]]);
  scene.intro = {};
  listeners.pointerdown({ clientX: 200, clientY: 400, pointerId: 2 });
  listeners.pointerup({ clientX: 200, clientY: 400 });
  assert.deepEqual(moves, [[5, 4]]);
});
