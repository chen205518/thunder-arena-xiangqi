import './style.css';
import { ArenaScene } from './scene.js';
import { createGame, createInitialPieces, findPiece, getLegalMoves, applyMove, PIECE_NAMES, TYPE_NAMES, RED, BLACK, opposite } from './rules.js';
import { OnlineRoom } from './network.js';
import { SoundEffects, VoiceMessenger } from './audio.js';
import { VoiceGate } from './voice-gate.js';
import { createUndoState, undoEligibility, getUndoTarget } from './undo.js';
import { createClockState, advanceClock, completeClockMove, rewindClockIncrements, advancePause, CLOCK_CONFIG } from './clock.js';
import { getVoiceOwnerAfterMove, canUseLiveMicrophone } from './voice-mode.js';
import { RANK_NAMES, STARS_PER_RANK, loadRankRecord, saveRankRecord, updateRankRecord, rankStars } from './rank.js';
import { startVersionCheck } from './version-check.js';
import { chooseAiMove } from './ai.js';

const icons = {
  sword: '<svg viewBox="0 0 24 24"><path d="m14.5 4.5 5-2-2 5L9 17l-3 1 1-3 7.5-10.5Z"/><path d="m12 13 4 4M5 19l-2 2m4-4-4 4"/></svg>',
  users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/></svg>',
  local: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 12h18M12 3v18"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  cube: '<svg viewBox="0 0 24 24"><path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 7 9 5 9-5M3 7v10l9 5 9-5V7M12 12v10"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5Zm4 4a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5Zm5 4 5 6m0-6-5 6"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.4 2.3c-.9.4-.9 1-.9 1.7m0 3.5h.01"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="m5 12 14 0m-6-6 6 6-6 6"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="M22 2 11 13"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="m8 5 11 7-11 7V5Z"/></svg>',
};
const icon = name => `<span class="icon" aria-hidden="true">${icons[name] || ''}</span>`;
const $ = selector => document.querySelector(selector);

$('#app').innerHTML = `
  <div class="world-bg"></div>
  <div id="scene-wrap" aria-label="可旋转的三维象棋棋盘"></div>
  <div class="noise"></div>
  <header class="topbar">
    <button class="brand" id="brand-home" aria-label="返回首页"><span class="brand-seal">雷</span><span><b>雷霆象棋</b><small>THUNDER ARENA</small></span></button>
    <div class="home-nav"><span class="season"><i></i> 双人棋境 · 现已开放</span><button class="icon-button" id="help-btn" title="玩法说明">${icon('help')}</button><button class="icon-button sound-button" title="关闭音效" aria-label="关闭音效" aria-pressed="true">${icon('sound')}</button></div>
    <div class="game-nav hidden"><div class="room-pill" id="room-pill"></div><button class="icon-button" id="pause-btn" title="申请暂停">${icon('pause')}</button><button class="icon-button" id="flip-btn" title="复位机位">${icon('camera')}</button><button class="icon-button sound-button" title="关闭音效" aria-label="关闭音效" aria-pressed="true">${icon('sound')}</button><button class="icon-button" id="game-help-btn" title="玩法说明">${icon('help')}</button></div>
  </header>

  <main id="home-screen" class="home-screen">
    <section class="hero">
      <div class="eyebrow"><span></span> 雷霆棋境 · 声动开场</div>
      <h1>雷霆一响<br><em>落子开麦</em></h1>
      <p class="hero-desc">雷霆语音，声临棋境。与好友隔空交锋，或挑战六段人机。<br>落子有回响，开麦即主场。</p>
      <div class="rank-profile" id="rank-profile">
        <div class="rank-emblem" id="rank-emblem">新</div><div class="rank-copy"><small>雷霆试炼 · 六段人机</small><b id="rank-name">新手</b><div class="rank-stars" id="rank-stars"></div></div><span id="rank-record">0 胜 0 负</span>
      </div>
      <div class="mode-picker" role="radiogroup" aria-label="游戏模式">
        <button class="mode-option" data-game-mode="normal" role="radio" aria-checked="false">雷霆试炼<small>普通模式 · 六段人机</small></button>
        <button class="mode-option active" data-game-mode="voice" role="radio" aria-checked="true">雷霆语音<small>吃子传音 · 10 秒</small></button>
        <button class="mode-option" data-game-mode="pro" role="radio" aria-checked="false">雷霆麦权<small>传音 PRO · 实时发言</small></button>
      </div>
      <div class="home-actions">
        <button class="primary-button" id="create-btn">${icon('sword')}<span>创建在线对局<small>生成房间码 · 邀请好友</small></span>${icon('arrow')}</button>
        <button class="secondary-button" id="join-btn">${icon('users')} 加入好友房间</button>
        <button class="text-button" id="local-btn">${icon('local')} 本地双人对弈</button>
      </div>
      <div class="hero-features"><span>${icon('cube')} 黄杨木 · 精细凹刻</span><span>${icon('mic')} 吃子传音 · 10 秒</span></div>
    </section>
    <div class="board-caption"><span>枫 涟 莲 境</span><small>一池暖玉 · 轻拖微调 · 松手回弹</small></div>
    <footer class="home-footer"><span>XIANGQI REIMAGINED</span><span>无需下载 · 打开即玩</span></footer>
  </main>

  <main id="game-screen" class="game-screen hidden">
    <div class="turn-banner" id="turn-banner"><i></i><span>红方行棋</span><small>点击棋子查看可行位置</small></div>
    <div class="player-hud opponent" id="opponent-hud"><div class="player-avatar">将</div><div><small id="opponent-label">黑方 · 执将者</small><b id="opponent-state">静候落子</b></div><div class="clock-block"><b id="opponent-clock">10:00</b><small id="opponent-turn">本手 30s</small></div><span class="player-gem"></span></div>
    <div class="player-hud self" id="self-hud"><div class="player-avatar">帅</div><div><small id="self-label">红方 · 执帅者</small><b id="self-state">由你先行</b></div><div class="clock-block"><b id="self-clock">10:00</b><small id="self-turn">本手 30s</small></div><span class="player-gem"></span></div>
    <aside class="battle-panel">
      <div class="panel-heading"><span>战局录</span><small id="move-count">第 0 回合</small></div>
      <div class="captured-section"><div><span>红方战损</span><div id="red-captured" class="captured-list"><small>暂无</small></div></div><div><span>黑方战损</span><div id="black-captured" class="captured-list"><small>暂无</small></div></div></div>
      <div class="history-heading">行棋纪事 <span>LIVE</span></div>
      <div class="move-history" id="move-history"><div class="empty-history"><b>雷霆棋局已启</b><span>红方先行，静候第一手</span></div></div>
      <div class="voice-rule"><div class="voice-rule-icon">${icon('mic')}</div><div><b>吃子传音</b><span>吃子后录制 10 秒语音<br>对方将直接听见你的声音</span></div><i id="mic-dot"></i></div>
      <div id="incoming-voice" class="incoming-voice hidden"><div class="incoming-icon">${icon('mic')}</div><div><b>对方传来语音</b><span id="incoming-state">正在播放…</span></div><button id="replay-voice">${icon('play')} 播放</button></div>
      <div id="voice-dock" class="voice-dock hidden" role="status">
        <div class="recording-pulse">${icon('mic')}</div><div class="recording-copy"><b id="voice-prompt-title">吃子传音 · 长按说话</b><span><i id="recording-time">0.0</i> / 10 秒 · 左滑取消</span></div><div class="recording-track"><i id="recording-progress"></i></div><button id="cancel-voice">不发送</button><button class="send-voice" id="hold-voice">${icon('mic')} 按住说话</button>
      </div>
      <div class="panel-actions"><button id="undo-btn">${icon('back')} 申请悔棋<small id="undo-count">3 / 3</small></button><button id="restart-btn">${icon('camera')} 再来一局</button><button id="leave-btn">${icon('back')} 离开对局</button></div>
    </aside>
  </main>

  <div id="toast" class="toast" role="status"></div>
  <div id="orientation-guide" class="orientation-guide" role="status" aria-label="请旋转至竖屏">
    <div class="orientation-phone" aria-hidden="true"><span>雷</span></div>
    <p>竖屏，更好落子</p>
    <small>请旋转至竖屏<br>在莲境中从容对弈</small>
  </div>
  <div id="modal-root"></div>
`;

let scene;
let sceneReady = false;
try {
  scene = new ArenaScene($('#scene-wrap'), handleSquare);
  scene.syncPieces(createInitialPieces(), false);
} catch (error) {
  $('#scene-wrap').innerHTML = '<div class="webgl-error">当前浏览器无法开启 3D 战场，请启用硬件加速或更换新版浏览器。</div>';
  console.error(error);
}

const sound = new SoundEffects();
scene?.ready.then(() => {
  sceneReady = true;
  updateVoiceModeUI();
});
const voiceGate = new VoiceGate();
let game = createGame();
let mode = 'home';
let gameVariant = 'voice';
let localPractice = false;
let rankRecord = loadRankRecord();
let rankResultRecorded = false;
let voiceOwner = null;
let voiceOwnerByMove = { 0: null };
let myColor = RED;
let selected = null;
let legalMoves = [];
let room = null;
let history = [];
let gameSnapshots = [structuredClone(game)];
let undoState = createUndoState();
let pendingUndo = null;
let undoWaiting = false;
let clockState = createClockState();
let clockLastTick = performance.now();
let lastClockSync = 0;
let pendingPause = null;
let pauseWaiting = false;
let proCallStarting = false;
let proRemotePlaying = false;
let pendingProStream = null;
let voicePromptMove = null;
let holdRecording = false;
let releaseRequested = false;
let holdCancelArmed = false;
let holdStartX = 0;
let voiceTakeId = 0;
let endShown = false;
let waitingForSync = false;
let aiTurnToken = 0;
let aiThinking = false;
let homeTransitionId = 0;
let currentReplay = null;
let incomingTimer = null;
let toastTimer;
const phoneLandscapeQuery = window.matchMedia('(orientation: landscape) and (max-height: 520px) and (max-width: 1000px) and (pointer: coarse)');

const voice = new VoiceMessenger({
  onProgress(seconds) {
    $('#recording-time').textContent = seconds.toFixed(1);
    $('#recording-progress').style.width = `${seconds * 10}%`;
  },
  onState(state) {
    if (state === 'recording') {
      $('#voice-dock').classList.remove('hidden');
      $('#voice-prompt-title').textContent = '正在录音 · 左滑取消';
      $('#hold-voice').innerHTML = `${icon('mic')} 正在录音…`;
      $('#voice-dock').classList.remove('cancel-armed');
    } else {
      $('#voice-dock').classList.toggle('hidden', voicePromptMove === null);
      $('#voice-dock').classList.remove('cancel-armed');
      $('#voice-prompt-title').textContent = '吃子传音 · 长按说话';
      $('#hold-voice').innerHTML = `${icon('mic')} 按住说话`;
    }
    const dot = $('#mic-dot');
    dot.className = state;
    const messages = { denied: '麦克风未授权，语音暂不可用', unavailable: '当前浏览器不支持录音', ready: '麦克风已就绪' };
    if (state === 'denied' || state === 'unavailable') toast(messages[state]);
  },
  async onSend(payload) {
    closeVoicePrompt();
    if (mode === 'online') {
      if (!room?.send({ type: 'voice', ...payload })) toast('连接已断开，语音未能发送');
      else toast('语音已传向对方');
    } else if (mode === 'local') {
      await receiveVoice(payload);
    }
  },
  onIncoming({ playing, play, audio, moveNumber }) {
    voiceGate.lock(moveNumber, '对方语音播放中，结束后才能行棋');
    currentReplay = async () => {
      try {
        const started = await play();
        if (started === false) throw new Error('音频播放尚未解锁');
        $('.incoming-voice b').textContent = '对方传来语音';
        $('#incoming-state').textContent = '正在播放…播放结束后才能行棋';
        $('#replay-voice').classList.add('hidden');
        clearTimeout(incomingTimer);
        incomingTimer = setTimeout(hideIncomingVoice, 13000);
      } catch {
        showAudioUnlock('对方语音已收到，轻触后即可收听');
      }
    };
    $('#incoming-voice').classList.remove('hidden');
    $('.incoming-voice b').textContent = '对方传来语音';
    $('#incoming-state').textContent = playing ? '正在播放…播放结束后才能行棋' : '点击播放，听完后才能行棋';
    $('#replay-voice').innerHTML = `${icon('play')} 播放`;
    $('#replay-voice').classList.toggle('hidden', playing);
    if (!playing) showAudioUnlock('对方语音已收到，轻触后即可收听');
    sound.play('voice');
    audio.onended = () => {
      $('.incoming-voice b').textContent = '对方传来语音';
      $('#incoming-state').textContent = '播放完毕，可以行棋';
      $('#replay-voice').innerHTML = `${icon('play')} 重听`;
      $('#replay-voice').classList.remove('hidden');
      if (voiceGate.release(moveNumber)) {
        updateUI();
        if (!game.winner) toast('语音播放完毕，现在可以行棋');
      }
    };
    updateUI();
    if (playing) {
      clearTimeout(incomingTimer);
      incomingTimer = setTimeout(hideIncomingVoice, 13000);
    }
  },
});

function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2600);
}

function hideIncomingVoice() {
  clearTimeout(incomingTimer);
  $('#incoming-voice').classList.add('hidden');
}

function showAudioUnlock(message) {
  clearTimeout(incomingTimer);
  $('#incoming-voice').classList.remove('hidden');
  $('.incoming-voice b').textContent = '轻触开启对方声音';
  $('#incoming-state').textContent = message;
  $('#replay-voice').classList.remove('hidden');
  $('#replay-voice').innerHTML = `${icon('sound')} 开启声音`;
}

async function playProStream(stream) {
  pendingProStream = stream;
  const played = await voice.playStream(stream);
  if (pendingProStream !== stream || gameVariant !== 'pro' || voiceOwner === myColor || mode !== 'online') {
    voice.stopProAudio();
    return false;
  }
  proRemotePlaying = played;
  if (played) {
    hideIncomingVoice();
  } else {
    showAudioUnlock('对方语音已就绪，轻触后即可收听');
    currentReplay = () => playProStream(stream);
  }
  updateVoiceModeUI();
  return played;
}

function lockVoiceTurn(moveNumber, reason = '等待对方吃子语音，播放结束后才能行棋') {
  voiceGate.lock(moveNumber, reason);
  selected = null;
  legalMoves = [];
  scene?.setSelected(null);
  updateUI();
}

function skipVoiceTurn(moveNumber) {
  closeVoicePrompt();
  if (mode === 'online') room?.send({ type: 'voice-skip', moveNumber });
  if (voiceGate.release(moveNumber)) updateUI();
}

function prepareVoiceIfNeeded() {
  if (gameVariant === 'normal') return Promise.resolve(false);
  return voice.prepare().then(ready => {
    if (gameVariant === 'pro') syncProVoice(true);
    return ready;
  });
}

function setVoiceOwner(owner, force = false) {
  const changed = voiceOwner !== owner;
  voiceOwner = owner;
  voiceOwnerByMove[game.moveNumber] = owner;
  syncProVoice(force || changed);
}

function syncProVoice(force = false) {
  if (gameVariant !== 'pro' || mode === 'home') {
    pendingProStream = null;
    proRemotePlaying = false;
    hideIncomingVoice();
    voice.stopProAudio();
    voice.setProEnabled(false);
    updateVoiceModeUI();
    return;
  }
  const canSpeak = canUseLiveMicrophone(gameVariant, voiceOwner, myColor);
  voice.setProEnabled(mode === 'local' ? Boolean(voiceOwner) : canSpeak);
  if (mode === 'online') {
    if (canSpeak) {
      if (!proCallStarting && (force || !room?.mediaCall)) {
        proCallStarting = true;
        voice.prepare().then(ready => {
          if (ready && gameVariant === 'pro' && voiceOwner === myColor) {
            const started = room?.startCall(voice.stream);
            if (!started) toast('实时语音连接未能启动');
          }
          if (!ready) toast('麦克风未授权，实时传音不可用');
        }).finally(() => { proCallStarting = false; });
      }
    } else if (force) {
      pendingProStream = null;
      proRemotePlaying = false;
      hideIncomingVoice();
      room?.stopCall();
      voice.stopProAudio();
    }
  }
  updateVoiceModeUI();
}

function updateVoiceModeUI() {
  document.querySelectorAll('[data-game-mode]').forEach(button => {
    const active = button.dataset.gameMode === gameVariant;
    button.classList.toggle('active', active);
    button.setAttribute('aria-checked', String(active));
  });
  const title = $('.voice-rule b');
  const description = $('.voice-rule > div:nth-child(2) > span');
  if (!title || !description) return;
  if (localPractice && mode === 'local') {
    title.textContent = '本地双人 · 无语音';
    description.innerHTML = '同一设备轮流走棋 · 不计入人机段位';
  } else if (gameVariant === 'normal') {
    title.textContent = `雷霆试炼 · ${RANK_NAMES[rankRecord.rankIndex]}`;
    description.innerHTML = '单机六段关卡，段位越高，AI 越强<br>你执红先行，胜利三星后升段';
  } else if (gameVariant === 'pro') {
    title.textContent = '雷霆麦权 · 传音 PRO';
    description.innerHTML = voiceOwner
      ? proRemotePlaying && voiceOwner !== myColor ? `正在接收${undoColorName(voiceOwner)}实时语音` : `${undoColorName(voiceOwner)}持续发言 · 另一方静音`
      : '首次吃子后获得实时麦权';
  } else {
    title.textContent = '雷霆语音 · 吃子传音';
    description.innerHTML = '吃子后长按录音，松开发送<br>播放结束后对方才能行棋';
  }
  const profile = $('#rank-profile');
  profile.classList.toggle('hidden', gameVariant !== 'normal');
  $('.rank-copy small').textContent = `雷霆试炼 · 第 ${rankRecord.rankIndex + 1} 关`;
  $('#rank-name').textContent = RANK_NAMES[rankRecord.rankIndex];
  $('#rank-emblem').textContent = RANK_NAMES[rankRecord.rankIndex][0];
  $('#rank-stars').innerHTML = rankStars(rankRecord).map(active => `<i class="${active ? 'active' : ''}">★</i>`).join('');
  $('#rank-record').textContent = `${rankRecord.wins} 胜 ${rankRecord.losses} 负`;
  const solo = gameVariant === 'normal';
  const createButton = $('#create-btn');
  createButton.innerHTML = scene && !sceneReady
    ? `${icon('cube')}<span>正在准备棋境<small>加载 3D 棋盘与纯木棋子</small></span>`
    : solo
      ? `${icon('sword')}<span>开始人机试炼<small>挑战本段 AI · 单机开局</small></span>${icon('arrow')}`
      : `${icon('sword')}<span>创建在线对局<small>生成房间码 · 邀请好友</small></span>${icon('arrow')}`;
  createButton.disabled = Boolean(scene && !sceneReady);
  $('#join-btn').disabled = createButton.disabled;
  $('#local-btn').disabled = createButton.disabled;
  $('#join-btn').classList.toggle('hidden', solo);
  $('#local-btn').classList.toggle('wide-action', solo);
  if (mode === 'local') updateUI();
}

function resetClock() {
  clockState = createClockState();
  voicePromptMove = null;
  holdRecording = false;
  releaseRequested = false;
  holdCancelArmed = false;
  voiceTakeId += 1;
  clockLastTick = performance.now();
  lastClockSync = 0;
  pendingPause = null;
  pauseWaiting = false;
}

function clockBlocked() {
  return mode === 'home' || Boolean(scene?.intro) || game.winner || phoneLandscapeQuery.matches || voiceGate.locked || pendingUndo || undoWaiting || pendingPause || pauseWaiting || (mode === 'online' && !room?.connected);
}

function formatClock(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function updateClockUI() {
  if (mode === 'home') return;
  const selfColor = mode === 'online' ? myColor : isAiGame() ? RED : game.turn;
  const opponentColor = opposite(selfColor);
  for (const [prefix, color] of [['self', selfColor], ['opponent', opponentColor]]) {
    const total = $(`#${prefix}-clock`);
    const turn = $(`#${prefix}-turn`);
    if (!total || !turn) continue;
    total.textContent = formatClock(clockState[color].remaining);
    total.classList.toggle('urgent', clockState[color].remaining <= 20000);
    turn.textContent = clockState.paused ? `暂停 ${Math.ceil(clockState.pauseRemaining / 1000)}s` : game.turn === color ? `本手 ${Math.ceil(clockState.turnRemaining / 1000)}s` : '等待';
    turn.classList.toggle('urgent', game.turn === color && clockState.turnRemaining <= 10000 && !clockState.paused);
  }
  const countdown = $('#pause-countdown');
  if (countdown) countdown.textContent = Math.ceil(clockState.pauseRemaining / 1000);
  const pauseButton = $('#pause-btn');
  if (pauseButton) {
    const used = clockState.pauseUsed[mode === 'online' ? myColor : isAiGame() ? RED : game.turn];
    pauseButton.title = clockState.paused ? '提前继续对局' : `申请 60 秒暂停 · 剩余 ${1 - used} 次`;
    pauseButton.classList.toggle('paused', clockState.paused);
  }
}

function finishByTimeout(winner) {
  if (game.winner) return;
  game = { ...game, winner, endReason: '超时' };
  updateUI();
  if (mode === 'online') sendSync();
  showResult();
}

function tickClock() {
  const now = performance.now();
  const elapsed = now - clockLastTick;
  clockLastTick = now;
  if (mode === 'home') return;
  if (clockState.paused) {
    if (advancePause(clockState, elapsed)) resumeGame();
    updateClockUI();
    return;
  }
  if (!clockBlocked()) {
    const winner = advanceClock(clockState, game.turn, elapsed);
    if (winner && (mode === 'local' || room?.isHost)) finishByTimeout(winner);
  }
  updateClockUI();
  if (mode === 'online' && room?.isHost && room.connected && now - lastClockSync > 1000) {
    room.send({ type: 'clock-sync', clock: clockState });
    lastClockSync = now;
  }
}

setInterval(tickClock, 100);

function isAiGame() {
  return mode === 'local' && gameVariant === 'normal' && !localPractice;
}

function cancelAiTurn() {
  aiTurnToken += 1;
  aiThinking = false;
}

async function scheduleAiTurn() {
  if (!isAiGame() || game.turn !== BLACK || game.winner || aiThinking || clockBlocked()) return;
  const token = ++aiTurnToken;
  const moveNumber = game.moveNumber;
  aiThinking = true;
  updateUI();
  try {
    const move = await chooseAiMove(structuredClone(game), rankRecord.rankIndex);
    if (token !== aiTurnToken || !isAiGame() || game.turn !== BLACK || game.moveNumber !== moveNumber || game.winner) return;
    aiThinking = false;
    if (clockBlocked()) { updateUI(); return; }
    if (!move) {
      game = { ...game, winner: RED, endReason: '无棋可走' };
      updateUI();
      setTimeout(showResult, 650);
      return;
    }
    commitMove(move.pieceId, move.row, move.col);
  } catch (error) {
    console.error('AI 行棋失败：', error);
    if (token !== aiTurnToken) return;
    aiThinking = false;
    updateUI();
    toast('AI 暂时无法落子，请重试本关');
  }
}

let modalDismissible = true;
function closeModal() {
  modalDismissible = true;
  $('#modal-root').innerHTML = '';
}
function dismissModal() {
  if (modalDismissible) closeModal();
}
function modal(content, className = '', dismissible = true) {
  modalDismissible = dismissible;
  $('#modal-root').innerHTML = `<div class="modal-backdrop ${className}"><section class="modal" role="dialog" aria-modal="true">${content}</section></div>`;
  $('.modal-backdrop').addEventListener('click', event => { if (event.target === $('.modal-backdrop')) dismissModal(); });
}

function showHelp() {
  const practice = mode === 'local' && localPractice;
  const voiceHelp = practice
    ? '两名玩家在同一台设备上轮流走棋，不启用 AI、语音或人机段位。'
    : gameVariant === 'normal'
      ? '普通模式为单人人机试炼。你执红先行，AI 执黑；六段逐步提高计算深度并减少失误，每局胜利获得一星，三星升段。'
      : gameVariant === 'pro'
        ? '首次吃子后获得实时麦权，可持续发言，另一方静音；对方再次吃子后麦权切换。'
        : '吃子后长按录音、松开发送，最长 10 秒；录音时左滑后松开可取消本次并重录，选择不发送则对方直接行棋。';
  const modeHelp = practice ? '本地双人 · 同屏练习' : gameVariant === 'normal' ? '雷霆试炼 · 六段人机' : gameVariant === 'pro' ? '雷霆麦权 · 实时发言' : '雷霆语音 · 吃子传音';
  const fourthHelp = gameVariant === 'normal'
    ? '<span>04</span><b>本地双人练习</b><p>也可从首页进入本地双人对弈，在同一台设备上轮流走棋，熟悉棋盘与规则。</p>'
    : '<span>04</span><b>邀请好友交锋</b><p>创建房间并分享六位房间码。双方使用新版 Chrome、Edge 或 Safari，并允许麦克风权限。</p>';
  modal(`<button class="modal-close" data-close>${icon('close')}</button><div class="modal-kicker">HOW TO PLAY</div><h2>落子有法，传音有声</h2><div class="help-grid"><div><span>01</span><b>经典象棋规则</b><p>红方先行。马蹩腿、象塞眼、炮翻山、将帅不照面等规则均已生效，将死或困毙即获胜。</p></div><div><span>02</span><b>操纵立体战场</b><p>点击棋子显示合法落点，再点击落点行棋。轻拖可微调视角，松手自动回弹到固定机位。</p></div><div><span>03</span><b>${modeHelp}</b><p>${voiceHelp}</p></div><div>${fourthHelp}</div></div><button class="primary-button compact" data-close>明白了，进入棋局 ${icon('arrow')}</button>`);
  $('[data-close]').focus();
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', closeModal));
}

function showJoin(prefill = '') {
  modal(`<button class="modal-close" data-close>${icon('close')}</button><div class="modal-kicker">JOIN THE ARENA</div><h2>应约入局</h2><p class="modal-desc">输入好友分享的六位房间码</p><label class="code-input"><span>房间码</span><input id="room-code-input" maxlength="6" autocomplete="off" spellcheck="false" placeholder="例如 A7K9P2" value="${prefill.replace(/[^A-Z0-9]/gi, '').toUpperCase()}" /></label><button class="primary-button compact" id="confirm-join">${icon('users')} 加入对局 ${icon('arrow')}</button><p class="modal-footnote">连接成功后，你将执黑方，房主执红方</p>`);
  const input = $('#room-code-input');
  input.focus();
  input.addEventListener('input', () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  input.addEventListener('keydown', event => { if (event.key === 'Enter') $('#confirm-join').click(); });
  $('[data-close]').addEventListener('click', closeModal);
  $('#confirm-join').addEventListener('click', () => {
    const code = input.value.trim();
    if (code.length !== 6) return toast('请输入完整的六位房间码');
    closeModal();
    sound.unlock();
    startOnline(false, code);
  });
}

function showWaiting(code) {
  const invite = `${location.origin}${location.pathname}?room=${code}`;
  modal(`<div class="modal-kicker">ROOM IS READY</div><h2>雷霆棋局已启，静待对手</h2><p class="modal-desc">把房间码发给好友，对方加入后即执黑应战</p><button class="room-code-display" id="copy-code" title="复制房间码">${code.split('').map(char => `<span>${char}</span>`).join('')}</button><button class="primary-button compact" id="share-invite">${icon('users')} 微信邀请好友</button><button class="secondary-button wide" id="copy-invite">${icon('copy')} 复制邀请链接</button><div class="waiting-line"><i></i> 正在等待好友加入…</div><button class="text-button" id="cancel-wait">取消并返回</button>`, 'waiting-modal');
  $('#copy-code').addEventListener('click', () => copyText(code, '房间码已复制'));
  $('#copy-invite').addEventListener('click', () => copyText(invite, '邀请链接已复制'));
  $('#share-invite').addEventListener('click', async () => {
    if (navigator.share) {
      try { await navigator.share({ title: '雷霆象棋', text: `来和我下一局雷霆象棋，房间码 ${code}`, url: invite }); } catch {}
    } else {
      await copyText(invite, '邀请链接已复制，请在微信中发送给好友');
    }
  });
  $('#cancel-wait').addEventListener('click', goHome);
}

async function copyText(text, success) {
  try { await navigator.clipboard.writeText(text); toast(success); }
  catch { toast(`请手动复制：${text}`); }
}

function setupRoom(host, code) {
  room?.destroy();
  room = new OnlineRoom({
    onRoom(roomCode) {
      enterGame('online', RED);
      showWaiting(roomCode);
      window.history.replaceState(null, '', `${location.pathname}?room=${roomCode}`);
    },
    onStart(color) {
      enterGame('online', color);
      closeModal();
      if (host) sendSync();
      toast(host ? '对手已入局，由你先行' : '已连接，房主执红先行');
    },
    onData: handleNetworkData,
    getMediaStream: () => voice.stream,
    onStream(stream) {
      if (gameVariant === 'pro' && voiceOwner !== myColor) playProStream(stream);
    },
    onMediaState(message) {
      toast(message);
      const title = $('.voice-rule b');
      if (title && gameVariant === 'pro') title.textContent = message;
    },
    onError(message) { toast(message); if (!room?.connected) closeModal(); },
    onDisconnect() {
      if (mode !== 'online') return;
      pendingProStream = null;
      hideIncomingVoice();
      room?.stopCall();
      voice.stopProAudio();
      proRemotePlaying = false;
      toast('对方已离开棋局');
      updateUI();
    },
  });
  if (host) room.create();
  else room.join(code);
}

async function startOnline(host, code) {
  if (scene && !sceneReady) {
    modal(`<div class="loading-rune">雷</div><h2>正在准备棋境</h2><p class="modal-desc">加载 3D 棋盘与纯木棋子，准备好后自动继续…</p>`);
    await scene.ready;
  }
  modal(`<div class="loading-rune">雷</div><h2>${host ? '正在创建棋局' : '正在寻找棋局'}</h2><p class="modal-desc">建立加密点对点连接…</p>`);
  setupRoom(host, code);
}

function enterGame(nextMode, color = RED, practice = false) {
  const fromHome = mode === 'home';
  const continueIntro = Boolean(scene?.intro && nextMode === 'online');
  const transitionId = ++homeTransitionId;
  cancelAiTurn();
  mode = nextMode;
  localPractice = nextMode === 'local' && practice;
  myColor = color;
  game = createGame();
  gameSnapshots = [structuredClone(game)];
  undoState = createUndoState();
  pendingUndo = null;
  undoWaiting = false;
  rankResultRecorded = false;
  resetClock();
  voiceOwner = null;
  voiceOwnerByMove = { 0: null };
  voice.stopProAudio();
  proRemotePlaying = false;
  pendingProStream = null;
  hideIncomingVoice();
  voice.setProEnabled(false);
  updateVoiceModeUI();
  prepareVoiceIfNeeded();
  history = [];
  selected = null;
  legalMoves = [];
  endShown = false;
  waitingForSync = false;
  voiceGate.reset();
  closeModal();
  document.body.classList.add('playing');
  document.body.classList.toggle('entering', fromHome || continueIntro);
  $('#home-screen').classList.toggle('leaving', fromHome);
  $('#home-screen').classList.toggle('hidden', !fromHome);
  if (fromHome) {
    setTimeout(() => {
      if (transitionId === homeTransitionId && mode !== 'home') $('#home-screen').classList.add('hidden');
    }, 420);
  }
  $('#game-screen').classList.remove('hidden');
  $('.home-nav').classList.add('hidden');
  $('.game-nav').classList.remove('hidden');
  scene?.syncPieces(game.pieces, false);
  scene?.setSelected(null);
  scene?.showLastMove(null);
  if (fromHome && scene) {
    scene.startIntro(color, () => {
      document.body.classList.remove('entering');
      clockLastTick = performance.now();
      updateUI();
      scheduleAiTurn();
    });
  } else if (!continueIntro) {
    scene?.setHome(false);
    if (nextMode === 'online' && color === BLACK) scene?.flip(BLACK);
  }
  updateUI();
  if (!fromHome) scheduleAiTurn();
}

function goHome() {
  homeTransitionId += 1;
  cancelAiTurn();
  voice.destroy();
  room?.destroy();
  room = null;
  mode = 'home';
  game = createGame();
  gameSnapshots = [structuredClone(game)];
  undoState = createUndoState();
  pendingUndo = null;
  undoWaiting = false;
  voiceGate.reset();
  resetClock();
  selected = null;
  closeModal();
  document.body.classList.remove('playing', 'entering');
  $('#home-screen').classList.remove('hidden', 'leaving');
  $('#game-screen').classList.add('hidden');
  $('.home-nav').classList.remove('hidden');
  $('.game-nav').classList.add('hidden');
  pendingProStream = null;
  hideIncomingVoice();
  if (scene) { scene.interactive = false; scene.setHome(true); scene.syncPieces(game.pieces, false); scene.setSelected(null); scene.showLastMove(null); }
  window.history.replaceState(null, '', location.pathname);
}

function handleSquare(row, col) {
  if (mode === 'home' || scene?.intro || game.winner || waitingForSync || (mode === 'online' && !room?.connected)) return;
  if (voiceGate.locked) return toast(voiceGate.reason);
  if (pendingUndo || undoWaiting) return toast('悔棋申请正在审批，暂时不能行棋');
  if (pendingPause || pauseWaiting || clockState.paused) return toast('对局暂停中，继续后才能行棋');
  if (mode === 'online' && game.turn !== myColor) return toast('对方正在行棋，请稍候');
  if (isAiGame() && game.turn === BLACK) return toast('AI 正在思考，请稍候');
  const piece = findPiece(game, row, col);
  if (selected) {
    const move = legalMoves.find(m => m.row === row && m.col === col);
    if (move) return requestMove(selected.id, row, col);
  }
  if (piece?.color === game.turn && (mode === 'local' || piece.color === myColor)) {
    selected = piece;
    legalMoves = getLegalMoves(piece, game.pieces);
    scene?.setSelected(piece, legalMoves);
    sound.play('select');
    if (!legalMoves.length) toast('这枚棋子当前没有合法落点');
  } else {
    selected = null;
    legalMoves = [];
    scene?.setSelected(null);
  }
}

function requestMove(pieceId, row, col) {
  if (scene?.intro) return;
  if (isAiGame() && game.turn === BLACK) return toast('AI 正在思考，请稍候');
  if (voiceGate.locked) return toast(voiceGate.reason);
  if (pendingUndo || undoWaiting) return toast('悔棋申请正在审批，暂时不能行棋');
  if (pendingPause || pauseWaiting || clockState.paused) return toast('对局暂停中，继续后才能行棋');
  if (mode === 'online' && myColor === BLACK) {
    if (!room.send({ type: 'move-request', pieceId, row, col })) toast('连接中断，请重新进入房间');
    else waitingForSync = true;
    selected = null;
    legalMoves = [];
    scene?.setSelected(null);
    return;
  }
  commitMove(pieceId, row, col);
}

function commitMove(pieceId, row, col) {
  if (voiceGate.locked) { toast(voiceGate.reason); return false; }
  if (pendingUndo || undoWaiting) { toast('悔棋申请正在审批，暂时不能行棋'); return false; }
  if (pendingPause || pauseWaiting || clockState.paused) { toast('对局暂停中，继续后才能行棋'); return false; }
  const previousTurn = game.turn;
  tickClock();
  if (game.winner) return false;
  const result = applyMove(game, pieceId, row, col);
  if (!result.ok) { toast(result.error); return false; }
  completeClockMove(clockState, previousTurn);
  clockLastTick = performance.now();
  const previousNumber = game.moveNumber;
  game = result.game;
  gameSnapshots[game.moveNumber] = structuredClone(game);
  addHistory(game.lastMove);
  selected = null;
  legalMoves = [];
  scene?.setSelected(null);
  scene?.syncPieces(game.pieces);
  scene?.showLastMove(game.lastMove);
  sound.play(result.captured ? 'capture' : 'move');
  if (game.check && !game.winner) setTimeout(() => sound.play('check'), 250);
  if (result.captured) {
    if (gameVariant === 'voice' && mode === 'online' && game.lastMove.color !== myColor) lockVoiceTurn(game.moveNumber);
    triggerVoice(game.lastMove);
  }
  if (mode === 'online') sendSync();
  updateUI();
  if (game.winner) setTimeout(showResult, 650);
  else scheduleAiTurn();
  return previousNumber !== game.moveNumber;
}

function addHistory(move) {
  if (history.some(item => item.moveNumber === game.moveNumber)) return;
  history.push({ moveNumber: game.moveNumber, move });
}

function openVoicePrompt(moveNumber) {
  voicePromptMove = moveNumber;
  holdRecording = false;
  releaseRequested = false;
  holdCancelArmed = false;
  $('#voice-dock').classList.remove('cancel-armed');
  $('#recording-time').textContent = '0.0';
  $('#recording-progress').style.width = '0%';
  $('#voice-prompt-title').textContent = '吃子传音 · 长按说话';
  $('#hold-voice').innerHTML = `${icon('mic')} 按住说话`;
  $('#voice-dock').classList.remove('hidden');
}

function closeVoicePrompt() {
  voicePromptMove = null;
  holdRecording = false;
  releaseRequested = false;
  holdCancelArmed = false;
  voiceTakeId += 1;
  $('#voice-dock').classList.add('hidden');
  $('#voice-dock').classList.remove('cancel-armed');
}

function triggerVoice(move) {
  if (gameVariant === 'normal') return;
  if (gameVariant === 'pro') {
    setVoiceOwner(getVoiceOwnerAfterMove(voiceOwner, move));
    return;
  }
  const moveNumber = game.moveNumber;
  if (mode === 'local') lockVoiceTurn(moveNumber, '吃子语音录制与播放中，结束后对方才能行棋');
  if (mode === 'local' || move.color === myColor) {
    setTimeout(() => {
      if (game.moveNumber === moveNumber && mode !== 'home') openVoicePrompt(moveNumber);
    }, 420);
  }
}

function sendSync(type = 'sync') {
  room?.send({ type, game, undo: undoState, history, clock: clockState, variant: gameVariant, voiceOwner });
}

function receiveSync(remoteGame, reset = false, rollback = false, meta = null) {
  if (!remoteGame?.pieces || (!reset && !rollback && remoteGame.moveNumber < game.moveNumber)) return;
  const isNew = remoteGame.moveNumber > game.moveNumber;
  waitingForSync = false;
  game = remoteGame;
  if (meta?.undo) undoState = structuredClone(meta.undo);
  const previousVariant = gameVariant;
  if (meta?.variant) gameVariant = meta.variant;
  if (previousVariant !== gameVariant && gameVariant !== 'pro') {
    pendingProStream = null;
    hideIncomingVoice();
    room?.stopCall();
    voice.stopProAudio();
    proRemotePlaying = false;
    voice.setProEnabled(false);
  }
  if (meta && Object.prototype.hasOwnProperty.call(meta, 'voiceOwner')) setVoiceOwner(meta.voiceOwner);
  if (previousVariant !== gameVariant) {
    updateVoiceModeUI();
    prepareVoiceIfNeeded();
  }
  if (meta?.clock) {
    clockState = structuredClone(meta.clock);
    clockLastTick = performance.now();
  }
  if (reset || rollback) {
    pendingUndo = null;
    undoWaiting = false;
    voiceGate.reset();
    voice.cancel();
    voice.stopPlayback();
    $('#voice-dock').classList.add('hidden');
    pendingProStream = null;
    hideIncomingVoice();
    endShown = false;
    closeModal();
    gameSnapshots = gameSnapshots.slice(0, game.moveNumber + 1);
    gameSnapshots[game.moveNumber] = structuredClone(game);
  }
  if (reset) history = [];
  if (meta?.history) history = structuredClone(meta.history);
  if (isNew && game.lastMove) {
    gameSnapshots[game.moveNumber] = structuredClone(game);
    addHistory(game.lastMove);
    scene?.syncPieces(game.pieces);
    scene?.showLastMove(game.lastMove);
    sound.play(game.lastMove.captured ? 'capture' : 'move');
    if (game.lastMove.captured) {
      if (gameVariant === 'voice' && game.lastMove.color !== myColor) lockVoiceTurn(game.moveNumber);
      triggerVoice(game.lastMove);
    }
  } else {
    scene?.syncPieces(game.pieces, false);
    if (reset) scene?.showLastMove(null);
  }
  selected = null;
  legalMoves = [];
  scene?.setSelected(null);
  updateUI();
  if (game.winner && !endShown) setTimeout(showResult, 650);
}

async function receiveVoice(payload) {
  if (!payload.data || payload.data.byteLength > 2_000_000) {
    toast('语音数据异常，已忽略');
    if (voiceGate.release(payload.moveNumber)) updateUI();
    return;
  }
  try {
    await voice.receive(payload);
  } catch {
    if (voiceGate.release(payload.moveNumber)) updateUI();
    toast('语音播放失败，可以继续行棋');
  }
}

function handleNetworkData(data) {
  if (!data || typeof data !== 'object') return;
  if (data.type === 'move-request' && room?.isHost && game.turn === BLACK) {
    if (!commitMove(data.pieceId, data.row, data.col)) sendSync();
  } else if (data.type === 'sync' && !room?.isHost) receiveSync(data.game, false, false, data);
  else if (data.type === 'reset' && !room?.isHost) receiveSync(data.game, true, false, data);
  else if (data.type === 'undo-sync' && !room?.isHost) {
    receiveSync(data.game, false, true, data);
    toast('对方已同意悔棋，棋盘已恢复');
  } else if (data.type === 'undo-request') receiveUndoRequest(data);
  else if (data.type === 'undo-response') receiveUndoResponse(data);
  else if (data.type === 'clock-sync' && !room?.isHost) {
    clockState = structuredClone(data.clock);
    clockLastTick = performance.now();
    updateClockUI();
  } else if (data.type === 'pause-request') receivePauseRequest(data);
  else if (data.type === 'pause-response') receivePauseResponse(data);
  else if (data.type === 'pause-resume' && room?.isHost) resumeGame();
  else if (data.type === 'pause-sync' && !room?.isHost) {
    pendingPause = null;
    pauseWaiting = false;
    receiveSync(data.game, false, false, data);
    if (clockState.paused) showPauseOverlay();
    else closeModal();
    updateClockUI();
  } else if (data.type === 'voice') {
    const expected = room?.isHost ? BLACK : RED;
    if (game.lastMove?.captured && game.lastMove.color === expected && data.moveNumber === game.moveNumber && data.duration <= 10.2) receiveVoice(data);
  } else if (data.type === 'voice-skip') {
    const expected = room?.isHost ? BLACK : RED;
    if (game.lastMove?.captured && game.lastMove.color === expected && data.moveNumber === game.moveNumber) {
      if (voiceGate.release(data.moveNumber)) updateUI();
    }
  } else if (data.type === 'rematch' && room?.isHost) {
    restartGame();
    toast('对方已接受再来一局');
  } else if (data.type === 'full') {
    toast('这个房间已有两位棋手');
    goHome();
  }
}

function undoColorName(color) {
  return color === RED ? '红方' : '黑方';
}

function requestUndo() {
  if (mode === 'home' || game.winner) return toast('本局当前无法申请悔棋');
  if (voiceGate.locked) return toast('请先听完吃子语音，再申请悔棋');
  if (pendingPause || pauseWaiting || clockState.paused) return toast('暂停流程结束后才能申请悔棋');
  if (pendingUndo || undoWaiting) return toast('已有一项悔棋申请等待处理');
  const color = mode === 'online' ? myColor : isAiGame() ? RED : game.turn;
  const eligible = undoEligibility(undoState, color, history);
  if (!eligible.ok) return toast(eligible.error);
  const target = getUndoTarget(history, game.moveNumber, color);
  if (!target || !gameSnapshots[target.targetMoveNumber]) return toast('当前没有可恢复的对局状态');
  if (isAiGame()) cancelAiTurn();
  pendingUndo = { requester: color, ...target, fromMoveNumber: game.moveNumber };
  undoWaiting = true;
  if (mode === 'online') {
    if (room?.isHost) room.send({ type: 'undo-request', ...pendingUndo });
    else room.send({ type: 'undo-request', requester: color });
  }
  showUndoDialog();
  updateUI();
}

function receiveUndoRequest(data) {
  const requester = data.requester;
  if (![RED, BLACK].includes(requester)) return;
  const eligible = undoEligibility(undoState, requester, history);
  if (!eligible.ok || pendingUndo || game.winner) {
    room?.send({ type: 'undo-response', approved: false, requester, undo: undoState, error: eligible.error || '当前无法处理悔棋申请' });
    return;
  }
  const target = getUndoTarget(history, game.moveNumber, requester);
  if (!target) return;
  pendingUndo = { requester, ...target, fromMoveNumber: game.moveNumber };
  undoWaiting = true;
  showUndoDialog();
  updateUI();
}

function showUndoDialog() {
  if (!pendingUndo) return;
  const { requester, plies } = pendingUndo;
  if (isAiGame()) {
    const request = pendingUndo;
    modal(`<div class="modal-kicker">UNDO REQUEST</div><h2>红方申请悔棋</h2><p class="modal-desc">正在等待 AI 审核。本次将撤回 ${plies} 手棋，恢复到你最近一手之前。</p><div class="waiting-line"><i></i> AI 正在确认棋局…</div>`);
    setTimeout(() => {
      if (pendingUndo === request && isAiGame()) respondUndo(true);
    }, 650);
    return;
  }
  const canRespond = mode === 'local' || requester !== myColor;
  if (!canRespond) {
    toast(`${undoColorName(requester)}悔棋申请已发送，等待对方审批`);
    return;
  }
  modal(`<div class="modal-kicker">UNDO REQUEST</div><h2>${undoColorName(requester)}申请悔棋</h2><p class="modal-desc">将撤回 ${plies} 手棋，恢复到${undoColorName(requester)}最近一手之前。<br>接受后消耗 1 次悔棋次数；拒绝则累计 1 次拒绝。</p><div class="undo-summary"><span>剩余悔棋 ${3 - undoState[requester].used} 次</span><span>已被拒绝 ${undoState[requester].rejected} / 3 次</span></div><div class="undo-choice"><button id="undo-approve">接受</button><button id="undo-reject" class="reject">拒绝</button></div>`, '', false);
  $('#undo-approve').addEventListener('click', () => respondUndo(true));
  $('#undo-reject').addEventListener('click', () => respondUndo(false));
}

function respondUndo(approved) {
  if (!pendingUndo) return;
  if (mode === 'online' && !room?.isHost) {
    room.send({ type: 'undo-response', approved, requester: pendingUndo.requester });
    closeModal();
    toast('已将选择告知房主');
    return;
  }
  const pending = pendingUndo;
  const { requester, targetMoveNumber } = pending;
  if (game.moveNumber !== pending.fromMoveNumber) return toast('棋局已变化，请重新申请');
  if (!approved) {
    undoState[requester].rejected = Math.min(3, undoState[requester].rejected + 1);
    pendingUndo = null;
    undoWaiting = false;
    closeModal();
    if (mode === 'online') room.send({ type: 'undo-response', approved: false, requester, undo: undoState });
    updateUI();
    scheduleAiTurn();
    toast(`已拒绝${undoColorName(requester)}的悔棋申请`);
    return;
  }
  if (isAiGame()) cancelAiTurn();
  const snapshot = gameSnapshots[targetMoveNumber];
  if (!snapshot) return toast('恢复失败，对局状态不存在');
  undoState[requester].used += 1;
  rewindClockIncrements(clockState, history.filter(item => item.moveNumber > targetMoveNumber));
  clockLastTick = performance.now();
  game = structuredClone(snapshot);
  if (gameVariant === 'pro') setVoiceOwner(voiceOwnerByMove[targetMoveNumber] || null, true);
  history = history.filter(item => item.moveNumber <= targetMoveNumber);
  gameSnapshots = gameSnapshots.slice(0, targetMoveNumber + 1);
  pendingUndo = null;
  undoWaiting = false;
  voiceGate.reset();
  voice.cancel();
  voice.stopPlayback();
  $('#voice-dock').classList.add('hidden');
  pendingProStream = null;
  hideIncomingVoice();
  endShown = false;
  selected = null;
  legalMoves = [];
  scene?.setSelected(null);
  scene?.syncPieces(game.pieces, false);
  scene?.showLastMove(game.lastMove);
  closeModal();
  if (mode === 'online') sendSync('undo-sync');
  updateUI();
  scheduleAiTurn();
  toast(`已同意${undoColorName(requester)}悔棋，棋盘已恢复`);
}

function receiveUndoResponse(data) {
  if (data.approved) {
    respondUndo(true);
    return;
  }
  if (data.undo) undoState = structuredClone(data.undo);
  pendingUndo = null;
  undoWaiting = false;
  closeModal();
  updateUI();
  toast(data.error || `对方拒绝了悔棋申请，已被拒绝 ${undoState[data.requester].rejected} / 3 次`);
}

function requestPause() {
  if (clockState.paused) return resumeGame();
  if (game.winner) return toast('本局已经结束');
  if (voiceGate.locked || pendingUndo || undoWaiting) return toast('请先完成当前语音或悔棋流程');
  if (pendingPause || pauseWaiting) return toast('已有暂停申请等待处理');
  const requester = mode === 'online' ? myColor : isAiGame() ? RED : game.turn;
  if (clockState.pauseUsed[requester] >= 1) return toast('本方暂停次数已用完');
  pendingPause = { requester };
  pauseWaiting = true;
  if (mode === 'online') room?.send({ type: 'pause-request', requester });
  showPauseDialog();
  updateClockUI();
}

function receivePauseRequest(data) {
  if (![RED, BLACK].includes(data.requester) || pendingPause || game.winner) return;
  if (clockState.pauseUsed[data.requester] >= 1) {
    room?.send({ type: 'pause-response', approved: false, requester: data.requester, error: '暂停次数已用完' });
    return;
  }
  pendingPause = { requester: data.requester };
  pauseWaiting = true;
  showPauseDialog();
  updateClockUI();
}

function showPauseDialog() {
  if (!pendingPause) return;
  const requester = pendingPause.requester;
  if (mode === 'online' && requester === myColor) {
    toast(`${undoColorName(requester)}暂停申请已发送`);
    return;
  }
  modal(`<div class="modal-kicker">PAUSE REQUEST</div><h2>${undoColorName(requester)}申请暂停</h2><p class="modal-desc">接受后，对局将暂停 60 秒，双方棋钟停止计时。<br>倒计时结束会自动继续，也可以提前恢复。</p><div class="undo-choice"><button id="pause-approve">接受</button><button id="pause-reject" class="reject">拒绝</button></div>`, '', false);
  $('#pause-approve').addEventListener('click', () => respondPause(true));
  $('#pause-reject').addEventListener('click', () => respondPause(false));
}

function respondPause(approved) {
  if (!pendingPause) return;
  const requester = pendingPause.requester;
  if (mode === 'online' && !room?.isHost) {
    room.send({ type: 'pause-response', approved, requester });
    closeModal();
    return;
  }
  pendingPause = null;
  pauseWaiting = false;
  closeModal();
  if (!approved) {
    if (mode === 'online') room.send({ type: 'pause-response', approved: false, requester });
    updateClockUI();
    toast('已拒绝暂停申请');
    return;
  }
  clockState.paused = true;
  clockState.pauseRemaining = CLOCK_CONFIG.pauseMs;
  clockState.pauseUsed[requester] += 1;
  clockLastTick = performance.now();
  showPauseOverlay();
  if (mode === 'online') sendSync('pause-sync');
  updateClockUI();
}

function receivePauseResponse(data) {
  if (data.approved) {
    respondPause(true);
    return;
  }
  pendingPause = null;
  pauseWaiting = false;
  closeModal();
  updateClockUI();
  toast(data.error || '对方拒绝了暂停申请');
}

function showPauseOverlay() {
  modal(`<div class="modal-kicker">PAUSED</div><h2>对局已暂停</h2><div class="pause-countdown"><b id="pause-countdown">60</b><span>秒后自动继续</span></div><p class="modal-desc">双方棋钟均已停止，准备好后可提前继续。</p><button class="primary-button compact" id="resume-game">继续对局</button>`);
  $('#resume-game').addEventListener('click', resumeGame);
}

function resumeGame() {
  if (!clockState.paused) return;
  clockState.paused = false;
  clockState.pauseRemaining = 0;
  pendingPause = null;
  pauseWaiting = false;
  clockLastTick = performance.now();
  closeModal();
  if (mode === 'online') {
    if (room?.isHost) sendSync('pause-sync');
    else room.send({ type: 'pause-resume' });
  }
  updateClockUI();
  scheduleAiTurn();
  toast('对局继续');
}

const chineseNumbers = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const fileName = (color, col) => chineseNumbers[color === RED ? 9 - col : col + 1];
function moveNotation(move) {
  const name = PIECE_NAMES[move.type][move.color];
  const origin = fileName(move.color, move.from.col);
  if (move.from.row === move.row) return `${name}${origin}平${fileName(move.color, move.col)}`;
  const forward = move.color === RED ? move.row < move.from.row : move.row > move.from.row;
  const diagonal = ['horse', 'elephant', 'advisor'].includes(move.type);
  const amount = diagonal ? fileName(move.color, move.col) : chineseNumbers[Math.abs(move.row - move.from.row)];
  return `${name}${origin}${forward ? '进' : '退'}${amount}`;
}

function updateUI() {
  const isOnline = mode === 'online';
  const solo = isAiGame();
  const turnColor = game.turn;
  $('#room-pill').innerHTML = isOnline
    ? `<i class="connection-dot ${room?.connected ? 'online' : ''}"></i><span>${room?.connected ? `房间 ${room.code}` : '等待连接'}</span><button id="hud-copy" title="复制房间码">${icon('copy')}</button>`
    : solo ? `<span>雷霆试炼 · ${RANK_NAMES[rankRecord.rankIndex]}</span>` : '<span>本地双人 · 同屏对弈</span>';
  $('#hud-copy')?.addEventListener('click', () => copyText(room.code, '房间码已复制'));
  const selfColor = isOnline ? myColor : solo ? RED : turnColor;
  const opponentColor = opposite(selfColor);
  $('#self-label').textContent = solo ? '你 · 红方执帅' : `${isOnline ? '你 · ' : '当前 · '}${selfColor === RED ? '红方执帅' : '黑方执将'}`;
  $('#opponent-label').textContent = solo ? 'AI · 黑方执将' : `${isOnline ? '对手 · ' : '等待 · '}${opponentColor === RED ? '红方执帅' : '黑方执将'}`;
  $('#self-hud .player-avatar').textContent = selfColor === RED ? '帅' : '将';
  $('#self-hud').classList.toggle('red-player', selfColor === RED);
  $('#opponent-hud .player-avatar').textContent = opponentColor === RED ? '帅' : '将';
  $('#opponent-hud').classList.toggle('red-player', opponentColor === RED);
  $('#self-hud').classList.toggle('active', game.turn === selfColor && !game.winner && !voiceGate.locked);
  $('#opponent-hud').classList.toggle('active', game.turn === opponentColor && !game.winner && !voiceGate.locked);
  $('#self-state').textContent = voiceGate.locked ? '等待语音播放' : game.winner ? (game.winner === selfColor ? '本局得胜' : '胜负已分') : solo && aiThinking ? '等待 AI 应手' : game.turn === selfColor ? (game.check ? '将军！' : '轮到你了') : '静候对手';
  $('#opponent-state').textContent = voiceGate.locked ? '吃子传音中' : isOnline && !room?.connected ? '尚未连接' : game.winner ? (game.winner === opponentColor ? '本局得胜' : '胜负已分') : solo && scene?.intro ? '正在进入棋境' : solo && aiThinking ? 'AI 正在思考' : solo && game.turn === RED ? '静候你的落子' : game.turn === opponentColor ? '正在行棋' : '静候落子';
  const turnName = game.winner ? `${game.winner === RED ? '红方' : '黑方'}获胜` : solo && aiThinking ? 'AI 正在思考' : `${turnColor === RED ? '红方' : '黑方'}行棋`;
  $('#turn-banner').classList.toggle('black-turn', turnColor === BLACK);
  $('#turn-banner').classList.toggle('in-check', game.check);
  $('#turn-banner').classList.toggle('voice-locked', voiceGate.locked);
  $('#turn-banner span').textContent = voiceGate.locked ? '吃子传音 · 回合锁定' : game.check && !game.winner ? `${turnName} · 将军` : turnName;
  $('#turn-banner small').textContent = scene?.intro ? '镜头推进，棋境即将开启' : voiceGate.locked ? voiceGate.reason : game.winner ? '雷霆胜负已分' : solo && aiThinking ? `${RANK_NAMES[rankRecord.rankIndex]} AI 正在计算着法` : isOnline && game.turn !== myColor ? '对方正在思考' : '点击棋子查看可行位置';
  $('#move-count').textContent = `第 ${Math.ceil(game.moveNumber / 2)} 回合`;
  const initial = createInitialPieces();
  for (const color of [RED, BLACK]) {
    const lost = initial.filter(p => p.color === color && !game.pieces.some(current => current.id === p.id));
    $(`#${color}-captured`).innerHTML = lost.length ? lost.map(p => `<span title="${TYPE_NAMES[p.type]}">${PIECE_NAMES[p.type][color]}</span>`).join('') : '<small>暂无</small>';
  }
  $('#move-history').innerHTML = history.length ? history.map(({ moveNumber, move }) => `<div class="history-row ${move.color}"><span>${Math.ceil(moveNumber / 2).toString().padStart(2, '0')}</span><i>${move.color === RED ? '红' : '黑'}</i><b>${moveNotation(move)}</b>${move.captured ? `<em>吃 ${PIECE_NAMES[move.captured.type][move.captured.color]}</em>` : ''}</div>`).reverse().join('') : '<div class="empty-history"><b>雷霆棋局已启</b><span>红方先行，静候第一手</span></div>';
  $('#restart-btn').innerHTML = `${icon('camera')} ${isOnline && myColor === BLACK ? '邀请再来一局' : solo ? '重试本关' : '再来一局'}`;
  updateUndoUI();
  updateClockUI();
}

function updateUndoUI() {
  const button = $('#undo-btn');
  if (!button) return;
  const color = mode === 'online' ? myColor : isAiGame() ? RED : game.turn;
  const state = undoState[color];
  const eligible = undoEligibility(undoState, color, history);
  const canRespond = pendingUndo && !isAiGame() && (mode === 'local' || pendingUndo.requester !== myColor);
  button.disabled = canRespond ? false : Boolean(undoWaiting || !eligible.ok || game.winner || voiceGate.locked || (mode === 'online' && !room?.connected));
  button.innerHTML = `${icon('back')} ${canRespond ? '处理悔棋申请' : undoWaiting ? '等待对方审批' : `${undoColorName(color)}申请悔棋`}<small id="undo-count">剩 ${3 - state.used} · 拒 ${state.rejected}/3</small>`;
  button.title = canRespond ? '接受或拒绝对方的悔棋申请' : eligible.ok ? '申请后需对方同意' : eligible.error;
}

function restartGame() {
  cancelAiTurn();
  voice.cancel();
  voiceGate.reset();
  voice.stopPlayback();
  game = createGame();
  gameSnapshots = [structuredClone(game)];
  undoState = createUndoState();
  pendingUndo = null;
  undoWaiting = false;
  rankResultRecorded = false;
  resetClock();
  voiceOwner = null;
  voiceOwnerByMove = { 0: null };
  voice.stopProAudio();
  proRemotePlaying = false;
  pendingProStream = null;
  hideIncomingVoice();
  voice.setProEnabled(false);
  updateVoiceModeUI();
  prepareVoiceIfNeeded();
  history = [];
  endShown = false;
  selected = null;
  closeModal();
  scene?.syncPieces(game.pieces, false);
  scene?.showLastMove(null);
  scene?.setSelected(null);
  if (mode === 'online' && room?.isHost) sendSync('reset');
  updateUI();
  toast('新一局开始，红方先行');
}

function showResult() {
  if (endShown || !game.winner) return;
  endShown = true;
  cancelAiTurn();
  sound.play('win');
  const solo = isAiGame();
  const localWinner = game.winner === RED ? '红方执帅者' : '黑方执将者';
  const won = solo ? game.winner === RED : mode === 'local' || game.winner === myColor;
  const resultDescription = game.endReason === '超时'
    ? `${undoColorName(opposite(game.winner))}用时耗尽，本局判负。`
    : won ? '运筹帷幄，一战定乾坤。' : '复盘此局，下次再决高下。';
  if (solo && !rankResultRecorded) {
    rankResultRecorded = true;
    rankRecord = updateRankRecord(rankRecord, game.winner === RED);
    saveRankRecord(rankRecord);
    updateVoiceModeUI();
  }
  const rankMarkup = solo
    ? `<div class="result-rank"><small>雷霆试炼</small><b>${RANK_NAMES[rankRecord.rankIndex]}</b><span>${rankStars(rankRecord).map(active => `<i class="${active ? 'active' : ''}">★</i>`).join('')}</span><em>${rankRecord.wins} 胜 ${rankRecord.losses} 负</em></div>`
    : '';
  const title = solo ? (won ? '雷霆告捷' : '再磨一剑') : mode === 'local' ? `${localWinner}获胜` : won ? '雷霆告捷' : '胜败乃兵家常事';
  modal(`<div class="result-sigil ${game.winner}">${game.winner === RED ? '帅' : '将'}</div><div class="modal-kicker">BATTLE COMPLETE</div><h2>${title}</h2><p class="modal-desc">${resultDescription}</p>${rankMarkup}<div class="result-stats"><div><b>${Math.ceil(game.moveNumber / 2)}</b><span>对局回合</span></div><div><b>${32 - game.pieces.length}</b><span>吃子总数</span></div><div><b>${solo ? RANK_NAMES[rankRecord.rankIndex] : history.filter(item => item.move.captured).length}</b><span>${solo ? '当前段位' : '传音机会'}</span></div></div><button class="primary-button compact" id="result-restart">${icon('camera')} ${solo ? '重试本关' : '再来一局'} ${icon('arrow')}</button><button class="text-button" id="result-home">返回首页</button>`);
  $('#result-restart').addEventListener('click', () => {
    if (mode === 'online' && myColor === BLACK) { room?.send({ type: 'rematch' }); closeModal(); toast('已向房主发出再战邀请'); }
    else restartGame();
  });
  $('#result-home').addEventListener('click', goHome);
}

function beginVoiceHold(event) {
  if (voicePromptMove === null || holdRecording || (event.button !== undefined && event.button !== 0)) return;
  event.preventDefault();
  const moveNumber = voicePromptMove;
  const takeId = ++voiceTakeId;
  holdRecording = true;
  releaseRequested = false;
  holdCancelArmed = false;
  holdStartX = event.clientX || 0;
  $('#voice-dock').classList.remove('cancel-armed');
  if (event.pointerId !== undefined) event.currentTarget.setPointerCapture(event.pointerId);
  voice.start(moveNumber).then(started => {
    if (takeId !== voiceTakeId) return;
    if (!started) {
      skipVoiceTurn(moveNumber);
      return;
    }
    if (voicePromptMove !== moveNumber) {
      voice.cancel();
      return;
    }
    if (releaseRequested) {
      if (holdCancelArmed) cancelVoiceTake();
      else voice.sendNow();
    }
  }).catch(() => { if (takeId === voiceTakeId) skipVoiceTurn(moveNumber); });
}

function moveVoiceHold(event) {
  if (!holdRecording) return;
  const shouldCancel = event.clientX - holdStartX <= -64;
  if (shouldCancel === holdCancelArmed) return;
  holdCancelArmed = shouldCancel;
  $('#voice-dock').classList.toggle('cancel-armed', shouldCancel);
  $('#voice-prompt-title').textContent = shouldCancel ? '松开取消本次录音' : '正在录音 · 左滑取消';
  $('#hold-voice').innerHTML = shouldCancel ? `${icon('close')} 松开重录` : `${icon('mic')} 正在录音…`;
}

function endVoiceHold(event) {
  if (!holdRecording) return;
  event?.preventDefault();
  releaseRequested = true;
  holdRecording = false;
  if (holdCancelArmed) cancelVoiceTake();
  else if (voice.recorder?.state === 'recording') voice.sendNow();
}

function cancelVoiceTake() {
  if (voicePromptMove === null) return;
  const moveNumber = voicePromptMove;
  voiceTakeId += 1;
  holdRecording = false;
  releaseRequested = false;
  holdCancelArmed = false;
  voice.cancel();
  openVoicePrompt(moveNumber);
  toast('已取消本次录音，请重新长按');
}

function cancelVoiceHold() {
  const moveNumber = voicePromptMove ?? voice.moveNumber;
  holdRecording = false;
  releaseRequested = false;
  voice.cancel();
  if (moveNumber !== null) skipVoiceTurn(moveNumber);
}

$('#hold-voice').addEventListener('pointerdown', beginVoiceHold);
$('#hold-voice').addEventListener('pointermove', moveVoiceHold);
$('#hold-voice').addEventListener('pointerup', endVoiceHold);
$('#hold-voice').addEventListener('pointercancel', cancelVoiceTake);
$('#hold-voice').addEventListener('contextmenu', event => event.preventDefault());
$('#hold-voice').addEventListener('keydown', event => {
  if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat) beginVoiceHold(event);
});
$('#hold-voice').addEventListener('keyup', event => {
  if (event.code === 'Space' || event.code === 'Enter') endVoiceHold(event);
});
$('#create-btn').addEventListener('click', () => {
  sound.unlock();
  if (gameVariant === 'normal') enterGame('local', RED);
  else { prepareVoiceIfNeeded(); startOnline(true); }
});
$('#join-btn').addEventListener('click', () => showJoin());
$('#local-btn').addEventListener('click', () => { sound.unlock(); prepareVoiceIfNeeded(); enterGame('local', RED, true); });
document.querySelectorAll('[data-game-mode]').forEach(button => button.addEventListener('click', () => {
  gameVariant = button.dataset.gameMode;
  updateVoiceModeUI();
}));
updateVoiceModeUI();
$('#help-btn').addEventListener('click', showHelp);
$('#game-help-btn').addEventListener('click', showHelp);
$('#brand-home').addEventListener('click', () => { if (mode !== 'home') goHome(); });
$('#leave-btn').addEventListener('click', goHome);
$('#undo-btn').addEventListener('click', () => {
  if (pendingUndo && !isAiGame() && (mode === 'local' || pendingUndo.requester !== myColor)) showUndoDialog();
  else if (undoWaiting) toast('悔棋申请已发出，请等待对方回应');
  else requestUndo();
});
$('#restart-btn').addEventListener('click', () => {
  if (mode === 'online' && myColor === BLACK) { room?.send({ type: 'rematch' }); toast('已向房主发出再战邀请'); }
  else restartGame();
});
$('#flip-btn').addEventListener('click', () => scene?.resetView());
$('#pause-btn').addEventListener('click', requestPause);
$('#cancel-voice').addEventListener('click', cancelVoiceHold);
$('#replay-voice').addEventListener('click', () => currentReplay?.());
document.querySelectorAll('.sound-button').forEach(button => button.addEventListener('click', () => {
  sound.enabled = !sound.enabled;
  const label = sound.enabled ? '关闭音效' : '开启音效';
  document.querySelectorAll('.sound-button').forEach(item => {
    item.innerHTML = icon(sound.enabled ? 'sound' : 'mute');
    item.classList.toggle('muted', !sound.enabled);
    item.title = label;
    item.setAttribute('aria-label', label);
    item.setAttribute('aria-pressed', String(sound.enabled));
  });
  if (sound.enabled) sound.play('move');
  toast(sound.enabled ? '音效已开启' : '音效已关闭');
}));
document.addEventListener('pointerdown', () => {
  if (sound.enabled) sound.unlock();
  if (gameVariant !== 'normal') voice.unlock();
}, { capture: true, passive: true });
document.addEventListener('keydown', event => {
  if ((event.code === 'Enter' || event.code === 'Space') && sound.enabled) sound.unlock();
  if ((event.code === 'Enter' || event.code === 'Space') && gameVariant !== 'normal') voice.unlock();
}, { capture: true });
document.addEventListener('keydown', event => { if (event.key === 'Escape') dismissModal(); });

function updateOrientationUI() {
  const blocked = phoneLandscapeQuery.matches;
  for (const selector of ['.topbar', '#scene-wrap', '#home-screen', '#game-screen', '#modal-root']) {
    $(selector).inert = blocked;
  }
}
phoneLandscapeQuery.addEventListener('change', updateOrientationUI);
updateOrientationUI();

const inviteCode = new URLSearchParams(location.search).get('room');
if (inviteCode && /^[A-Z0-9]{6}$/i.test(inviteCode)) showJoin(inviteCode);

startVersionCheck(() => {
  if (mode === 'home') {
    toast('发现新版本，正在为你更新…');
    setTimeout(() => location.reload(), 1200);
    return;
  }
  modal(`<div class="modal-kicker">UPDATE READY</div><h2>新版本已就绪</h2><p class="modal-desc">雷霆象棋已发布更新。刷新后即可体验最新内容，当前对局进度不会自动恢复。</p><button class="primary-button compact" id="update-now">立即更新</button><button class="text-button" id="update-later">稍后再说</button>`);
  $('#update-now').addEventListener('click', () => location.reload());
  $('#update-later').addEventListener('click', closeModal);
});
