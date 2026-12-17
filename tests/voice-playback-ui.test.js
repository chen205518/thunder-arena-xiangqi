import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { BLACK, RED } from '../src/rules.js';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const functions = source.match(/function hideIncomingVoice\(\) \{[\s\S]*?\n\}\n\nfunction lockVoiceTurn/)[0].replace(/\n\nfunction lockVoiceTurn[\s\S]*$/, '');

function createContext() {
  const node = () => {
    const element = {
      textContent: '',
      innerHTML: '',
      hidden: true,
      classList: {
        add() { element.hidden = true; },
        remove() { element.hidden = false; },
      },
    };
    return element;
  };
  const elements = Object.fromEntries(['#incoming-voice', '.incoming-voice b', '#incoming-state', '#replay-voice'].map(selector => [selector, node()]));
  const context = vm.createContext({
    $: selector => elements[selector],
    icon: () => '',
    incomingTimer: null,
    clearTimeout() {},
    setTimeout() { return 1; },
    pendingProStream: null,
    proRemotePlaying: false,
    currentReplay: null,
    gameVariant: 'pro',
    voiceOwner: BLACK,
    myColor: RED,
    mode: 'online',
    voice: {
      playing: true,
      async playStream() { return this.playing; },
      stopProAudio() {},
    },
    updateVoiceModeUI() {},
  });
  vm.runInContext(functions, context);
  return { context, elements };
}

test('PRO 只有真实播放成功才显示正在接收，失败后可轻触重试', async () => {
  const { context, elements } = createContext();
  context.voice.playing = false;
  const stream = { id: 'remote-audio' };
  assert.equal(await context.playProStream(stream), false);
  assert.equal(context.proRemotePlaying, false);
  assert.equal(elements['#incoming-voice'].hidden, false);
  assert.match(elements['#incoming-state'].textContent, /轻触后即可收听/);
  context.voice.playing = true;
  assert.equal(await context.currentReplay(), true);
  assert.equal(context.proRemotePlaying, true);
  assert.equal(elements['#incoming-voice'].hidden, true);
});

test('麦权切换后，旧音频流的异步结果不能恢复播放状态', async () => {
  const { context } = createContext();
  let resolvePlayback;
  let stopped = 0;
  context.voice.playStream = () => new Promise(resolve => { resolvePlayback = resolve; });
  context.voice.stopProAudio = () => { stopped += 1; };
  const stream = { id: 'old-owner-audio' };
  const pending = context.playProStream(stream);
  context.pendingProStream = null;
  context.voiceOwner = RED;
  context.proRemotePlaying = false;
  resolvePlayback(true);
  assert.equal(await pending, false);
  assert.equal(context.proRemotePlaying, false);
  assert.equal(stopped, 1);
});
