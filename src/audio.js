export class SoundEffects {
  constructor() {
    this.enabled = true;
    this.context = null;
  }

  unlock() {
    if (!this.context) this.context = new (window.AudioContext || window.webkitAudioContext)();
    if (this.context.state === 'suspended') this.context.resume();
  }

  playWoodImpact(strength = 1, delay = 0) {
    const now = this.context.currentTime + delay;
    const length = Math.floor(this.context.sampleRate * 0.065);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index++) {
      const decay = Math.exp(-index / (length * 0.22));
      data[index] = (Math.random() * 2 - 1) * decay;
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1050 + strength * 180;
    filter.Q.value = 0.75;
    const noiseGain = this.context.createGain();
    noiseGain.gain.setValueAtTime(0.16 * strength, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    source.connect(filter).connect(noiseGain).connect(this.context.destination);
    source.start(now);

    const knock = this.context.createOscillator();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(175 + strength * 35, now);
    knock.frequency.exponentialRampToValueAtTime(62, now + 0.09);
    const knockGain = this.context.createGain();
    knockGain.gain.setValueAtTime(0.12 * strength, now);
    knockGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    knock.connect(knockGain).connect(this.context.destination);
    knock.start(now);
    knock.stop(now + 0.12);
  }

  play(kind) {
    if (!this.enabled) return;
    this.unlock();
    if (kind === 'move') this.playWoodImpact(0.65);
    if (kind === 'capture') {
      this.playWoodImpact(1.25);
      this.playWoodImpact(0.72, 0.075);
    }
    const patterns = {
      select: [[420, 0.04, 0.025]],
      move: [[180, 0.07, 0.05], [260, 0.08, 0.04]],
      capture: [[120, 0.15, 0.1], [75, 0.22, 0.08], [420, 0.08, 0.04]],
      check: [[330, 0.12, 0.06], [440, 0.12, 0.06], [550, 0.2, 0.05]],
      win: [[262, 0.18, 0.05], [330, 0.18, 0.05], [392, 0.18, 0.05], [523, 0.5, 0.06]],
      voice: [[620, 0.08, 0.04], [820, 0.12, 0.04]],
    };
    let offset = 0;
    for (const [frequency, duration, volume] of patterns[kind] || patterns.move) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = kind === 'capture' ? 'sawtooth' : 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, this.context.currentTime + offset);
      gain.gain.linearRampToValueAtTime(volume, this.context.currentTime + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + offset + duration);
      oscillator.connect(gain).connect(this.context.destination);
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

  playStream(stream) {
    this.stopProAudio();
    if (this.audioContext) {
      this.remoteSource = this.audioContext.createMediaStreamSource(stream);
      this.remoteSource.connect(this.audioContext.destination);
      return;
    }
    this.remoteAudio = new Audio();
    this.remoteAudio.srcObject = stream;
    this.remoteAudio.play().catch(() => {});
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
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return false;
    if (!this.audioContext) this.audioContext = new Context();
    if (this.audioContext.state === 'suspended') await this.audioContext.resume();
    return this.audioContext.state === 'running';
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
    if (this.audioContext) {
      try {
        const buffer = await this.audioContext.decodeAudioData(data.slice(0));
        const audio = { onended: null };
        const play = async () => {
          if (this.audioContext.state === 'suspended') await this.audioContext.resume();
          const source = this.audioContext.createBufferSource();
          source.buffer = buffer;
          source.connect(this.audioContext.destination);
          source.onended = () => {
            if (this.activeSource === source) this.activeSource = null;
            audio.onended?.();
          };
          this.activeSource = source;
          source.start();
        };
        await play();
        this.onIncoming({ playing: true, play, audio, moveNumber });
        return;
      } catch {}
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
