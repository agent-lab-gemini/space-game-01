// Pure procedural Web Audio API sound engine for ASTRALIS: THE SILENT REACH.
// Lazily initializes on first user gesture and runs 100% offline with zero external audio assets.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ready = false;
    this.droneGain = null;
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.thrusterGain = null;
    this.thrusterFilter = null;
    this.beamGain = null;
    this.beamOsc = null;
    this.coronaGain = null;
    this.coronaOsc = null;
    this.mode = 'SPACE';
  }

  unlock() {
    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.32;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 6;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);

      this._initAmbient();
      this._initLoops();
      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  _createNoiseBuffer(seconds = 2) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  _initAmbient() {
    const now = this.ctx.currentTime;
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.06, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);

    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sine';
    this.droneOsc1.frequency.setValueAtTime(55, now);

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.setValueAtTime(82.41, now);

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 65;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    this.droneOsc1.connect(filter);
    this.droneOsc2.connect(filter);
    filter.connect(this.droneGain);
    this.droneGain.connect(this.master);

    this.droneOsc1.start(now);
    this.droneOsc2.start(now);
    lfo.start(now);
  }

  _initLoops() {
    const now = this.ctx.currentTime;
    const noiseBuf = this._createNoiseBuffer(2);

    // Thruster hiss loop
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    this.thrusterFilter = this.ctx.createBiquadFilter();
    this.thrusterFilter.type = 'bandpass';
    this.thrusterFilter.frequency.setValueAtTime(360, now);
    this.thrusterFilter.Q.setValueAtTime(1.4, now);

    this.thrusterGain = this.ctx.createGain();
    this.thrusterGain.gain.setValueAtTime(0.0001, now);

    src.connect(this.thrusterFilter);
    this.thrusterFilter.connect(this.thrusterGain);
    this.thrusterGain.connect(this.master);
    src.start(now);

    // Mining / Core-drill laser loop
    this.beamOsc = this.ctx.createOscillator();
    this.beamOsc.type = 'sawtooth';
    this.beamOsc.frequency.setValueAtTime(115, now);

    const beamFilter = this.ctx.createBiquadFilter();
    beamFilter.type = 'bandpass';
    beamFilter.frequency.setValueAtTime(620, now);
    beamFilter.Q.setValueAtTime(3.2, now);

    const beamLfo = this.ctx.createOscillator();
    beamLfo.frequency.value = 22;
    const beamLfoGain = this.ctx.createGain();
    beamLfoGain.gain.value = 45;
    beamLfo.connect(beamLfoGain);
    beamLfoGain.connect(this.beamOsc.frequency);

    this.beamGain = this.ctx.createGain();
    this.beamGain.gain.setValueAtTime(0.0001, now);

    this.beamOsc.connect(beamFilter);
    beamFilter.connect(this.beamGain);
    this.beamGain.connect(this.master);
    this.beamOsc.start(now);
    beamLfo.start(now);

    // Solar corona plasma-scoop harmonic hum
    this.coronaOsc = this.ctx.createOscillator();
    this.coronaOsc.type = 'triangle';
    this.coronaOsc.frequency.setValueAtTime(160, now);

    const coronaFilter = this.ctx.createBiquadFilter();
    coronaFilter.type = 'bandpass';
    coronaFilter.frequency.setValueAtTime(420, now);
    coronaFilter.Q.setValueAtTime(2.4, now);

    this.coronaGain = this.ctx.createGain();
    this.coronaGain.gain.setValueAtTime(0.0001, now);

    this.coronaOsc.connect(coronaFilter);
    coronaFilter.connect(this.coronaGain);
    this.coronaGain.connect(this.master);
    this.coronaOsc.start(now);
  }

  setMode(mode) {
    this.mode = mode;
    if (!this.ready || !this.droneOsc1) return;
    const now = this.ctx.currentTime;
    if (mode === 'SURFACE') {
      this.droneOsc1.frequency.setTargetAtTime(65.41, now, 0.6);
      this.droneOsc2.frequency.setTargetAtTime(98.0, now, 0.6);
    } else {
      this.droneOsc1.frequency.setTargetAtTime(55.0, now, 0.6);
      this.droneOsc2.frequency.setTargetAtTime(82.41, now, 0.6);
    }
  }

  setThrust(level) {
    if (!this.ready || !this.thrusterGain) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, level));
    this.thrusterGain.gain.setTargetAtTime(clamped * 0.14 + 0.0001, now, 0.06);
    this.thrusterFilter.frequency.setTargetAtTime(220 + clamped * 520, now, 0.06);
  }

  setBeam(active, pitch = 115) {
    if (!this.ready || !this.beamGain) return;
    const now = this.ctx.currentTime;
    this.beamGain.gain.setTargetAtTime(active ? 0.11 : 0.0001, now, 0.04);
    if (active) {
      this.beamOsc.frequency.setTargetAtTime(pitch, now, 0.05);
    }
  }

  setCorona(level, heat = 0) {
    if (!this.ready || !this.coronaGain || !this.coronaOsc) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, level));
    this.coronaGain.gain.setTargetAtTime(clamped > 0.01 ? 0.025 + clamped * 0.085 : 0.0001, now, 0.08);
    this.coronaOsc.frequency.setTargetAtTime(145 + clamped * 110 + heat * 1.4, now, 0.08);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.32, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  _tone(freq, dur, type = 'sine', vol = 0.14, freqEnd = null, delay = 0) {
    if (!this.ready || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playClick() {
    this._tone(680, 0.06, 'triangle', 0.09, 440);
  }

  playScanPing() {
    this._tone(520, 0.24, 'sine', 0.11, 980);
  }

  playScanComplete() {
    this._tone(523.25, 0.18, 'sine', 0.13, null, 0);
    this._tone(659.25, 0.2, 'sine', 0.13, null, 0.09);
    this._tone(1046.5, 0.36, 'triangle', 0.14, null, 0.18);
  }

  playPickup() {
    this._tone(740, 0.1, 'triangle', 0.1, 1180);
  }

  playDiscovery() {
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((f, i) => this._tone(f, 0.35, 'triangle', 0.12, null, i * 0.075));
  }

  playRelayChime() {
    const notes = [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this._tone(f, 0.65, 'sine', 0.14, null, i * 0.09));
  }

  playWarpJump() {
    this._tone(120, 0.75, 'sawtooth', 0.15, 1100);
    this._tone(240, 0.85, 'sine', 0.16, 80, 0.25);
  }

  playLanding() {
    this._tone(310, 0.45, 'triangle', 0.13, 95);
    this._tone(160, 0.55, 'sine', 0.12, 70, 0.15);
  }

  playRoverJump() {
    this._tone(180, 0.18, 'sawtooth', 0.08, 340);
  }

  playAlert() {
    this._tone(440, 0.14, 'square', 0.09, 320, 0);
    this._tone(440, 0.14, 'square', 0.09, 320, 0.18);
  }

  playThermalWarning() {
    this._tone(620, 0.11, 'sawtooth', 0.07, 460, 0);
    this._tone(840, 0.13, 'triangle', 0.08, 520, 0.13);
  }

  playSlingshot() {
    this._tone(210, 0.48, 'sine', 0.13, 860, 0);
    this._tone(320, 0.42, 'triangle', 0.11, 1120, 0.06);
    this._tone(640, 0.34, 'sine', 0.09, 1380, 0.14);
  }

  playDamage() {
    this._tone(140, 0.25, 'sawtooth', 0.16, 48);
  }
}
