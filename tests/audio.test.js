import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceMessenger } from '../src/audio.js';

class FakeRecorder {
  static isTypeSupported() { return true; }
  constructor(stream, options) {
    this.stream = stream;
    this.mimeType = options?.mimeType || 'audio/webm';
    this.state = 'inactive';
    FakeRecorder.instance = this;
  }
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    this.ondataavailable({ data: new Blob(['voice']) });
    queueMicrotask(() => this.onstop());
  }
}

function withMedia(getUserMedia, run) {
  const hasNavigator = globalThis.navigator !== undefined;
  if (!hasNavigator) Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  const originalMedia = Object.getOwnPropertyDescriptor(globalThis.navigator, 'mediaDevices');
  const originalRecorder = globalThis.MediaRecorder;
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  globalThis.MediaRecorder = FakeRecorder;
  return Promise.resolve(run()).finally(() => {
    if (!hasNavigator) delete globalThis.navigator;
    else if (originalMedia) Object.defineProperty(globalThis.navigator, 'mediaDevices', originalMedia);
    else delete globalThis.navigator.mediaDevices;
    globalThis.MediaRecorder = originalRecorder;
  });
}

test('录音可提前发送，并携带着法编号与音频数据', async () => {
  await withMedia(async () => ({ active: true, getTracks: () => [] }), async () => {
    let sent;
    const states = [];
    const messenger = new VoiceMessenger({ onProgress() {}, onState: state => states.push(state), onSend: payload => { sent = payload; }, onIncoming() {} });
    assert.equal(await messenger.start(7), true);
    assert.equal(messenger.recorder.state, 'recording');
    messenger.sendNow();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(sent.moveNumber, 7);
    assert.equal(sent.mime, 'audio/webm;codecs=opus');
    assert.ok(sent.data.byteLength > 0);
    assert.ok(sent.duration < 10);
    assert.deepEqual(states, ['ready', 'recording', 'ready']);
    messenger.destroy();
  });
});

test('取消录音不会发送音频', async () => {
  await withMedia(async () => ({ active: true, getTracks: () => [] }), async () => {
    let sends = 0;
    const messenger = new VoiceMessenger({ onProgress() {}, onState() {}, onSend() { sends++; }, onIncoming() {} });
    await messenger.start(3);
    messenger.cancel();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(sends, 0);
    messenger.destroy();
  });
});

test('麦克风拒绝授权时安全返回并报告状态', async () => {
  await withMedia(async () => { throw new Error('denied'); }, async () => {
    let state;
    const messenger = new VoiceMessenger({ onProgress() {}, onState: value => { state = value; }, onSend() {}, onIncoming() {} });
    assert.equal(await messenger.start(1), false);
    assert.equal(state, 'denied');
  });
});

test('达到 10 秒时无需点击即可自动发送', async () => {
  const originalInterval = globalThis.setInterval;
  const originalClear = globalThis.clearInterval;
  let tick;
  globalThis.setInterval = callback => { tick = callback; return 1; };
  globalThis.clearInterval = () => {};
  try {
    await withMedia(async () => ({ active: true, getTracks: () => [] }), async () => {
      let sent;
      const messenger = new VoiceMessenger({ onProgress() {}, onState() {}, onSend: payload => { sent = payload; }, onIncoming() {} });
      await messenger.start(9);
      messenger.startedAt = performance.now() - 10001;
      tick();
      await new Promise(resolve => setTimeout(resolve, 0));
      assert.equal(sent.moveNumber, 9);
      assert.equal(sent.duration, 10);
      messenger.destroy();
    });
  } finally {
    globalThis.setInterval = originalInterval;
    globalThis.clearInterval = originalClear;
  }
});

test('收到语音后通过已解锁音频通道直接播放', async () => {
  const sources = [];
  const context = {
    state: 'running', destination: {},
    decodeAudioData: async data => ({ byteLength: data.byteLength }),
    createBufferSource() {
      const source = { connect() {}, start() { this.started = true; } };
      sources.push(source);
      return source;
    },
  };
  let incoming;
  const messenger = new VoiceMessenger({ onProgress() {}, onState() {}, onSend() {}, onIncoming: value => { incoming = value; } });
  messenger.audioContext = context;
  await messenger.receive({ data: new Uint8Array([1, 2, 3]).buffer, mime: 'audio/webm', moveNumber: 4 });
  assert.equal(incoming.playing, true);
  assert.equal(incoming.moveNumber, 4);
  assert.equal(sources[0].started, true);
  let ended = false;
  incoming.audio.onended = () => { ended = true; };
  sources[0].onended();
  assert.equal(ended, true);
});

test('授权等待期间取消后不会开始旧录音', async () => {
  let resolveStream;
  await withMedia(() => new Promise(resolve => { resolveStream = resolve; }), async () => {
    const messenger = new VoiceMessenger({ onProgress() {}, onState() {}, onSend() {}, onIncoming() {} });
    const pending = messenger.start(1);
    await Promise.resolve();
    messenger.cancel();
    resolveStream({ active: true, getTracks: () => [] });
    assert.equal(await pending, false);
    assert.equal(messenger.recorder, null);
  });
});
