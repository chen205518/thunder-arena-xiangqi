export class SoundEffects {
  constructor() {
    this.enabled = true;
    this.context = null;
    this.master = null;
    this.buffers = new Map();
    this.loading = null;
  }

  async unlock() {
    try {
      if (this.context?.state === 'closed') {
        this.context = null;
        this.master = null;
      }
      if (!this.context) {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Context) return false;
        this.context = new Context();
      }
      if (!this.master) {
        this.master = this.context.createGain();
        this.master.gain.value = 0.9;
        this.master.connect(this.context.destination);
      }
      if (this.context.state !== 'running') await this.context.resume();
      await this.loadSamples();
      return this.context.state === 'running';
    } catch {
      return false;
    }
  }

  play(kind) {
    if (!this.enabled) return;
    const start = () => { if (this.enabled) this.playNow(kind); };
    if (this.context?.state === 'running') {
      if ((kind === 'move' || kind === 'capture') && !this.buffers.has(kind)) {
        this.loadSamples().then(start).catch(() => {});
      } else {
        start();
      }
      return;
    }
    this.unlock().then(unlocked => {
      if (unlocked) start();
    }).catch(() => {});
  }

  async loadSamples() {
    if (this.buffers.size === 2) return true;
    if (this.loading) return this.loading;
    if (typeof this.context.decodeAudioData !== 'function' || typeof fetch !== 'function') return false;
    const base = import.meta.env?.BASE_URL || '/';
    this.loading = Promise.all(['move', 'capture'].map(async kind => {
      const response = await fetch(`${base}audio/${kind}.mp3`);
      if (!response.ok) throw new Error(`音频加载失败：${kind}`);
      const data = await response.arrayBuffer();
      const buffer = await this.context.decodeAudioData(data);
      this.buffers.set(kind, buffer);
      return true;
    })).catch(() => {
      this.loading = null;
      return false;
    });
    return this.loading;
  }

  playSample(kind) {
    const buffer = this.buffers.get(kind);
    if (!buffer) return false;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    gain.gain.value = kind === 'move' ? 1.6 : 0.85;
    source.connect(gain).connect(this.master || this.context.destination);
    source.start();
    return true;
  }

  playWoodImpact(strength = 1, delay = 0) {
    const output = this.master || this.context.destination;
    const now = this.context.currentTime + delay;
    const length = Math.floor(this.context.sampleRate * 0.075);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index++) {
      const decay = Math.exp(-index / (length * 0.2));
      data[index] = (Math.random() * 2 - 1) * decay;
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1350 + strength * 220;
    filter.Q.value = 0.7;
    const noiseGain = this.context.createGain();
    noiseGain.gain.setValueAtTime(0.19 * strength, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    source.connect(filter).connect(noiseGain).connect(output);
    source.start(now);

    const knock = this.context.createOscillator();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(680 + strength * 120, now);
    knock.frequency.exponentialRampToValueAtTime(170 + strength * 35, now + 0.085);
    const knockGain = this.context.createGain();
    knockGain.gain.setValueAtTime(0.19 * strength, now);
    knockGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    knock.connect(knockGain).connect(output);
    knock.start(now);
    knock.stop(now + 0.13);

    const ring = this.context.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(1320 + strength * 160, now);
    ring.frequency.exponentialRampToValueAtTime(820, now + 0.06);
    const ringGain = this.context.createGain();
    ringGain.gain.setValueAtTime(0.085 * strength, now);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    ring.connect(ringGain).connect(output);
    ring.start(now);
    ring.stop(now + 0.09);
  }

  playNow(kind) {
    if ((kind === 'move' || kind === 'capture') && this.playSample(kind)) return;
    if (kind === 'move') this.playWoodImpact(0.65);
    if (kind === 'capture') {
      this.playWoodImpact(1.25);
      this.playWoodImpact(0.72, 0.075);
    }
    const patterns = {
      select: [[420, 0.04, 0.025]],
      move: [],
      capture: [[180, 0.12, 0.065], [720, 0.09, 0.04]],
      check: [[330, 0.12, 0.06], [440, 0.12, 0.06], [550, 0.2, 0.05]],
      win: [[262, 0.18, 0.05], [330, 0.18, 0.05], [392, 0.18, 0.05], [523, 0.5, 0.06]],
      voice: [[620, 0.08, 0.04], [820, 0.12, 0.04]],
    };
    const output = this.master || this.context.destination;
    let offset = 0;
    for (const [frequency, duration, volume] of patterns[kind] || []) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = kind === 'capture' ? 'triangle' : 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, this.context.currentTime + offset);
      gain.gain.linearRampToValueAtTime(volume, this.context.currentTime + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + offset + duration);
      oscillator.connect(gain).connect(output);
      oscillator.start(this.context.currentTime + offset);
      oscillator.stop(this.context.currentTime + offset + duration);
      offset += duration * 0.7;
    }
  }
}

export class VoiceMessenger {
  constructor({ onProgress, onState, onSend, onIncoming }) {
    this.onProgress = onProgress;
    this.onState = onState;
    this.onSend = onSend;
    this.onIncoming = onIncoming;
    this.stream = null;
    this.recorder = null;
    this.chunks = [];
    this.cancelled = false;
    this.startedAt = 0;
    this.timer = null;
    this.moveNumber = null;
    this.audioContext = null;
    this.startToken = 0;
    this.activeSource = null;
    this.activeAudio = null;
    this.remoteSource = null;
    this.remoteAudio = null;
  }

  setProEnabled(enabled) {
    if (this.stream) for (const track of this.stream.getAudioTracks()) track.enabled = enabled;
  }

  async playStream(stream) {
    this.stopProAudio();
    if (!stream || (typeof stream.getAudioTracks === 'function' && stream.getAudioTracks().length === 0)) return false;
    if (await this.unlock()) {
      try {
        this.remoteSource = this.audioContext.createMediaStreamSource(stream);
        this.remoteSource.connect(this.audioContext.destination);
        return true;
      } catch {}
    }
    if (typeof Audio !== 'function') return false;
    this.remoteAudio = new Audio();
    this.remoteAudio.autoplay = true;
    this.remoteAudio.playsInline = true;
    this.remoteAudio.srcObject = stream;
    try {
      await this.remoteAudio.play();
      return true;
    } catch {
      this.stopProAudio();
      return false;
    }
  }

  stopProAudio() {
    if (this.remoteSource) {
      this.remoteSource.disconnect();
      this.remoteSource = null;
    }
    if (this.remoteAudio) {
      this.remoteAudio.pause();
      this.remoteAudio.srcObject = null;
      this.remoteAudio = null;
    }
  }

  stopPlayback() {
    if (this.activeSource) {
      try { this.activeSource.stop(); } catch {}
      this.activeSource = null;
    }
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio = null;
    }
  }

  async unlock() {
    try {
      if (this.audioContext?.state === 'closed') this.audioContext = null;
      if (!this.audioContext) {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Context) return false;
        this.audioContext = new Context();
      }
      if (this.audioContext.state !== 'running') await this.audioContext.resume();
      return this.audioContext.state === 'running';
    } catch {
      return false;
    }
  }

  async prepare() {
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) {
      this.onState('unavailable');
      return false;
    }
    await this.unlock();
    if (this.stream?.active) return true;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      this.onState('ready');
      return true;
    } catch {
      this.onState('denied');
      return false;
    }
  }

  async start(moveNumber) {
    if (this.recorder?.state === 'recording') this.cancel();
    const token = ++this.startToken;
    const ready = await this.prepare();
    if (token !== this.startToken) return false;
    if (!ready) return false;
    const preferred = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm'].find(type => MediaRecorder.isTypeSupported(type));
    this.recorder = new MediaRecorder(this.stream, preferred ? { mimeType: preferred, audioBitsPerSecond: 64000 } : undefined);
    this.chunks = [];
    this.cancelled = false;
    this.moveNumber = moveNumber;
    this.startedAt = performance.now();
    this.recorder.ondataavailable = event => { if (event.data.size) this.chunks.push(event.data); };
    this.recorder.onstop = async () => {
      clearInterval(this.timer);
      const duration = Math.min(10, (performance.now() - this.startedAt) / 1000);
      if (!this.cancelled && this.chunks.length) {
        const blob = new Blob(this.chunks, { type: this.recorder.mimeType || 'audio/webm' });
        const data = await blob.arrayBuffer();
        this.onSend({ data, mime: blob.type, duration, moveNumber: this.moveNumber });
      }
      this.onState('ready');
    };
    this.recorder.start(250);
    this.onState('recording');
    this.onProgress(0);
    this.timer = setInterval(() => {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.onProgress(Math.min(seconds, 10));
      if (seconds >= 10) this.stop();
    }, 100);
    return true;
  }

  stop() {
    if (this.recorder?.state === 'recording') this.recorder.stop();
  }

  sendNow() {
    this.stop();
  }

  cancel() {
    this.startToken += 1;
    this.cancelled = true;
    clearInterval(this.timer);
    if (this.recorder?.state === 'recording') this.recorder.stop();
    else this.onState('ready');
  }

  async receive({ data, mime, moveNumber }) {
    this.stopPlayback();
    if (await this.unlock()) {
      try {
        const buffer = await this.audioContext.decodeAudioData(data.slice(0));
        const audio = { onended: null };
        const play = async () => {
          if (!await this.unlock()) throw new Error('音频播放尚未解锁');
          const source = this.audioContext.createBufferSource();
          source.buffer = buffer;
          source.connect(this.audioContext.destination);
          source.onended = () => {
            if (this.activeSource === source) this.activeSource = null;
            audio.onended?.();
          };
          this.activeSource = source;
          source.start();
          return true;
        };
        await play();
        this.onIncoming({ playing: true, play, audio, moveNumber });
        return;
      } catch {}
    }
    if (typeof Audio !== 'function') {
      const audio = { onended: null };
      this.onIncoming({ playing: false, play: async () => { throw new Error('当前浏览器无法播放音频'); }, audio, moveNumber });
      return;
    }
    const blob = new Blob([data], { type: mime || 'audio/webm' });
    if (this.incomingUrl) URL.revokeObjectURL(this.incomingUrl);
    this.incomingUrl = URL.createObjectURL(blob);
    const audio = new Audio(this.incomingUrl);
    this.activeAudio = audio;
    audio.addEventListener('ended', () => { if (this.activeAudio === audio) this.activeAudio = null; });
    audio.volume = 1;
    let playing = true;
    try { await audio.play(); } catch { playing = false; }
    this.onIncoming({ playing, play: () => audio.play(), audio, moveNumber });
  }

  destroy() {
    this.cancel();
    this.stopPlayback();
    this.stopProAudio();
    if (this.stream) for (const track of this.stream.getTracks()) track.stop();
    this.stream = null;
    if (this.incomingUrl) URL.revokeObjectURL(this.incomingUrl);
    this.audioContext?.close();
    this.audioContext = null;
  }
}
