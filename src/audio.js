// Procedural Web Audio API SFX engine with lazy initialization and mute toggle.
// Zero external audio files required.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.outputNode = null;
    this.muted = false;
    this._noiseBuffer = null;
    this._ventGain = null;
    this._ventSource = null;
    this._lastTiltAt = 0;
    this._lastLimitAt = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    // Shared master gain + soft limiter compressor prevents clipping on overlapping SFX
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.85;
    if (typeof this.ctx.createDynamicsCompressor === 'function') {
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);
    } else {
      this.masterGain.connect(this.ctx.destination);
    }
    this.outputNode = this.masterGain;
    this._noiseBuffer = this._createNoiseBuffer(1.2);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.03);
    }
    if (this.muted && this._ventGain && this.ctx) {
      this._ventGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _createNoiseBuffer(seconds) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setVenting(active) {
    if (!this.ctx || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;

    if (!this._ventGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.8;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.outputNode || this.ctx.destination);
      src.start(now);

      this._ventSource = src;
      this._ventGain = gain;
    }

    const target = active && !this.muted ? 0.14 : 0;
    this._ventGain.gain.setTargetAtTime(target, now, active ? 0.05 : 0.08);
  }

  playTilt(speed = 0.6) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Throttle ratchet ticks so continuous rotation sounds crisp, never spammy
    const minInterval = 0.14 - Math.min(0.05, speed * 0.05);
    if (now - this._lastTiltAt < minInterval) return;
    this._lastTiltAt = now;

    // Subtle brass gear body click
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 260 + speed * 90;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.38, now + 0.025);

    const vol = 0.018 + speed * 0.018;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

    osc.connect(gain);
    gain.connect(this.outputNode || this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);

    // Subtle metallic high-frequency tick
    const metal = this.ctx.createOscillator();
    const mGain = this.ctx.createGain();
    metal.type = 'square';
    metal.frequency.setValueAtTime(1180 + speed * 260, now);
    mGain.gain.setValueAtTime(vol * 0.25, now);
    mGain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);
    metal.connect(mGain);
    mGain.connect(this.outputNode || this.ctx.destination);
    metal.start(now);
    metal.stop(now + 0.016);
  }

  playLimitStop() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastLimitAt < 0.24) return;
    this._lastLimitAt = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.08);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.outputNode || this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playSwitchMirror() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.07);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.outputNode || this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playPrismRotate() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.035);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.outputNode || this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playPrismActivate() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const chord = [587.33, 880];
    chord.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      gain.gain.setValueAtTime(0.05, now + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.35);
      osc.connect(gain);
      gain.connect(this.outputNode || this.ctx.destination);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.36);
    });
  }

  playPrismBlocked() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.16);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.outputNode || this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playWarning() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.linearRampToValueAtTime(64, now + 0.9);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.outputNode || this.ctx.destination);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  playEruption() {
    if (this.muted || !this.ctx || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.75);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.outputNode || this.ctx.destination);
    src.start(now);
    src.stop(now + 0.85);
  }

  playMilestone(stage = 1) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [440, 554.37, 659.25, 880];
    const baseFreq = freqs[Math.min(freqs.length - 1, Math.max(0, stage - 1))];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.03, now + 0.16);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.outputNode || this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playWin() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.outputNode || this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  playLose() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playEruption();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.65);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.outputNode || this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.72);
  }
}
