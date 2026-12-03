const STORAGE_KEY = 'af_sfx_muted';

class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  _ensureCtx() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    return this.muted;
  }

  _tone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.08, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  _noise(duration, gainPeak = 0.06, filterFreq = 800, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    const t0 = ctx.currentTime + delay;
    gain.gain.setValueAtTime(gainPeak, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
  }

  playClick() {
    this._tone(640, 880, 0.045, 'sine', 0.045);
  }

  playStep() {
    this._noise(0.05, 0.03, 420);
  }

  playBolt() {
    this._tone(780, 220, 0.14, 'sawtooth', 0.055);
  }

  playMelee() {
    this._noise(0.11, 0.08, 650);
    this._tone(190, 75, 0.12, 'triangle', 0.09);
  }

  playCrit() {
    this._tone(520, 1040, 0.14, 'triangle', 0.09);
    this._tone(780, 1320, 0.18, 'sine', 0.075, 0.05);
  }

  playMiss() {
    this._tone(320, 160, 0.12, 'sine', 0.04);
  }

  playShieldBreak() {
    this._tone(960, 280, 0.2, 'square', 0.055);
    this._noise(0.14, 0.06, 1800, 0.02);
  }

  playBridgeCollapse() {
    this._noise(0.32, 0.12, 340);
    this._tone(140, 42, 0.34, 'sawtooth', 0.08);
  }

  playTurnChime() {
    this._tone(440, 660, 0.12, 'sine', 0.045);
  }

  playVictory() {
    this._tone(440, 440, 0.14, 'triangle', 0.07, 0);
    this._tone(554, 554, 0.14, 'triangle', 0.07, 0.1);
    this._tone(659, 880, 0.28, 'triangle', 0.08, 0.2);
  }
}

export const soundManager = new SoundManager();
