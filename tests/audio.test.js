import test from 'node:test';
import assert from 'node:assert/strict';
import { SoundEffects, VoiceMessenger } from '../src/audio.js';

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

function createAudioContext(state = 'suspended') {
  const calls = { oscillators: [], sources: [], resumes: 0 };
  const parameter = value => ({
    value,
    initialValue: value,
    setValueAtTime(next) { this.value = next; this.initialValue = next; },
    exponentialRampToValueAtTime(next) { this.value = next; },
    linearRampToValueAtTime(next) { this.value = next; },
  });
  const context = {
    state,
    currentTime: 0,
    sampleRate: 1000,
    destination: {},
    async resume() { calls.resumes += 1; this.state = 'running'; },
    createGain() {
      return { gain: parameter(1), connect(target) { return target; } };
    },
    createBuffer(channels, length) {
      return { getChannelData: () => new Float32Array(length) };
    },
    createBufferSource() {
      const source = {
        connect(target) { return target; },
        start() { calls.sources.push(this); },
      };
      return source;
    },
    createBiquadFilter() {
      return { frequency: parameter(0), Q: parameter(0), connect(target) { return target; } };
    },
    createOscillator() {
      return {
        frequency: parameter(0),
        connect(target) { return target; },
        start() { this.startFrequency = this.frequency.initialValue; calls.oscillators.push(this); },
        stop() {},
      };
    },
  };
  return { context, calls };
}

async function withAudioContext(context, run) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: function () { return context; } });
  try {
    return await run();
  } finally {
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else delete globalThis.AudioContext;
  }
}

test('落棋音效等待音频恢复后播放，并包含手机可听的中高频', async () => {
  const { context, calls } = createAudioContext();
  await withAudioContext(context, async () => {
    const sound = new SoundEffects();
    sound.play('move');
    assert.equal(calls.oscillators.length, 0);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.resumes, 1);
    assert.equal(calls.sources.length, 1);
    assert.equal(calls.oscillators.length, 2);
    assert.deepEqual(calls.oscillators.map(oscillator => oscillator.startFrequency), [758, 1424]);
    assert.ok(calls.oscillators.every(oscillator => oscillator.startFrequency < 2000));
  });
});

test('真实音频素材就绪时分别播放落子和吃子录音', () => {
  const { context, calls } = createAudioContext('running');
  const sound = new SoundEffects();
  sound.context = context;
  sound.buffers.set('move', { id: 'wood-move-recording' });
  sound.buffers.set('capture', { id: 'wood-capture-recording' });
  sound.play('move');
  sound.play('capture');
  assert.deepEqual(calls.sources.map(source => source.buffer.id), ['wood-move-recording', 'wood-capture-recording']);
  assert.equal(calls.oscillators.length, 0);
});

test('Safari 中断状态可以恢复并立即播放吃子碰撞', async () => {
  const { context, calls } = createAudioContext('interrupted');
  await withAudioContext(context, async () => {
    const sound = new SoundEffects();
    assert.equal(await sound.unlock(), true);
    sound.play('capture');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.resumes, 1);
    assert.equal(calls.sources.length, 2);
    assert.equal(calls.oscillators.length, 6);
    assert.ok(calls.oscillators.some(oscillator => oscillator.startFrequency >= 1300));
  });
});

test('恢复音频期间关闭音效不会补播旧声音', async () => {
  const { context, calls } = createAudioContext();
  await withAudioContext(context, async () => {
    const sound = new SoundEffects();
    sound.play('move');
    sound.enabled = false;
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.resumes, 1);
    assert.equal(calls.oscillators.length, 0);
    assert.equal(calls.sources.length, 0);
  });
});

test('浏览器不支持 Web Audio 时安全跳过音效', async () => {
  const audio = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const webkit = Object.getOwnPropertyDescriptor(globalThis, 'webkitAudioContext');
  delete globalThis.AudioContext;
  delete globalThis.webkitAudioContext;
  try {
    const sound = new SoundEffects();
    assert.equal(await sound.unlock(), false);
    assert.doesNotThrow(() => sound.play('move'));
  } finally {
    if (audio) Object.defineProperty(globalThis, 'AudioContext', audio);
    if (webkit) Object.defineProperty(globalThis, 'webkitAudioContext', webkit);
  }
});

async function withBlockedAudio(run) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Audio');
  Object.defineProperty(globalThis, 'Audio', {
    configurable: true,
    value: class {
      addEventListener() {}
      pause() {}
      async play() { throw new Error('autoplay blocked'); }
    },
  });
  try {
    return await run();
  } finally {
    if (original) Object.defineProperty(globalThis, 'Audio', original);
    else delete globalThis.Audio;
  }
}

test('语音自动播放被拒时报告待开启状态而不是假装正在播放', async () => {
  await withBlockedAudio(async () => {
    let incoming;
    let decoded = 0;
    const messenger = new VoiceMessenger({ onProgress() {}, onState() {}, onSend() {}, onIncoming: value => { incoming = value; } });
    messenger.audioContext = {
      state: 'suspended',
      async resume() { throw new Error('autoplay blocked'); },
      async decodeAudioData() { decoded += 1; },
    };
    await messenger.receive({ data: new Uint8Array([1, 2, 3]).buffer, mime: 'audio/webm', moveNumber: 8 });
    assert.equal(incoming.playing, false);
    assert.equal(incoming.moveNumber, 8);
    assert.equal(decoded, 0);
  });
});

test('PRO 实时音频流连接 Web Audio 输出后才算播放成功', async () => {
  const connections = [];
  const messenger = new VoiceMessenger({ onProgress() {}, onState() {}, onSend() {}, onIncoming() {} });
  const stream = { getAudioTracks: () => [{ id: 'audio' }] };
  messenger.audioContext = {
    state: 'running',
    destination: { id: 'speakers' },
    createMediaStreamSource(value) {
      const source = { stream: value, connect(target) { connections.push({ stream: value, target }); } };
      return source;
    },
  };
  assert.equal(await messenger.playStream(stream), true);
  assert.equal(connections.length, 1);
  assert.equal(connections[0].stream, stream);
  assert.equal(connections[0].target, messenger.audioContext.destination);
});

test('PRO 播放被拦截时返回失败并清理旧音频输出', async () => {
  await withBlockedAudio(async () => {
    const messenger = new VoiceMessenger({ onProgress() {}, onState() {}, onSend() {}, onIncoming() {} });
    messenger.audioContext = { state: 'suspended', async resume() { throw new Error('autoplay blocked'); } };
    const played = await messenger.playStream({ getAudioTracks: () => [{ id: 'audio' }] });
    assert.equal(played, false);
    assert.equal(messenger.remoteSource, null);
    assert.equal(messenger.remoteAudio, null);
  });
});
