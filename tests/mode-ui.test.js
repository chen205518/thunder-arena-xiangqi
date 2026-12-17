import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { RANK_NAMES, rankStars } from '../src/rank.js';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

test('模式说明写入文案容器，保留麦克风图标', () => {
  const node = () => {
    const element = {
      textContent: '',
      innerHTML: '',
      classes: {},
      classList: {
        toggle(name, force) { element.classes[name] = force; },
      },
    };
    return element;
  };
  const elements = Object.fromEntries([
    '.voice-rule b', '.voice-rule > div:nth-child(2) > span', '.voice-rule-icon .icon',
    '#rank-profile', '.rank-copy small', '#rank-name', '#rank-emblem', '#rank-stars',
    '#rank-record', '#create-btn', '#join-btn', '#local-btn',
  ].map(selector => [selector, node()]));
  elements['.voice-rule-icon .icon'].innerHTML = '<svg>mic</svg>';
  const context = vm.createContext({
    document: { querySelectorAll: () => [] },
    $: selector => elements[selector],
    icon: () => '',
    gameVariant: 'normal',
    mode: 'home',
    myColor: 'red',
    voiceOwner: null,
    proRemotePlaying: false,
    rankRecord: { rankIndex: 2, stars: 2, wins: 4, losses: 1 },
    RANK_NAMES,
    rankStars,
    undoColorName: color => color,
    updateUI() {},
  });
  const updateVoiceModeUI = source.match(/function updateVoiceModeUI\(\) \{[\s\S]*?\n\}\n\nfunction resetClock/)[0].replace(/\n\nfunction resetClock$/, '');
  vm.runInContext(updateVoiceModeUI, context);
  context.updateVoiceModeUI();
  assert.equal(elements['.voice-rule-icon .icon'].innerHTML, '<svg>mic</svg>');
  assert.match(elements['.voice-rule > div:nth-child(2) > span'].innerHTML, /段位越高，AI 越强/);
  assert.match(elements['#create-btn'].innerHTML, /开始人机试炼/);
  assert.equal(elements['#join-btn'].classes.hidden, true);
  assert.equal(elements['.rank-copy small'].textContent, '雷霆试炼 · 第 3 关');
});
