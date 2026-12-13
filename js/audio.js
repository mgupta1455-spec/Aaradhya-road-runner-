// ─────────────────────────────────────────────────────────────
// All sound is synthesised live with the Web Audio API:
// no audio files to download, license or host.
// ─────────────────────────────────────────────────────────────

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Synthwave chord progression: Am – F – C – G (MIDI notes)
const PROG = [
  [57, 60, 64],
  [53, 57, 60],
  [48, 52, 55],
  [55, 59, 62],
];

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.mode = 'menu';      // 'menu' (calm) or 'game' (with drums)
    this.wantMusic = false;
    this.playing = false;
    this.engine = null;
  }

  // Must be called from a user gesture (tap/click/key) – browsers block audio otherwise.
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());

    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxOn ? 0.8 : 0;
    this.sfxBus.connect(this.master);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicOn ? 0.3 : 0;
    this.musicBus.connect(this.master);

    // Echo for the arpeggio
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.357;
    const fb = ctx.createGain();
    fb.gain.value = 0.3;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(this.musicBus);
    this.arpBus = ctx.createGain();
    this.arpBus.connect(this.musicBus);
    this.arpBus.connect(delay);

    // Warm filtered bass
    const bassF = ctx.createBiquadFilter();
    bassF.type = 'lowpass';
    bassF.frequency.value = 650;
    bassF.connect(this.musicBus);
    this.bassBus = bassF;

    // 1 second of white noise, reused for crashes, hats, whooshes
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    if (this.wantMusic) this.startMusic();
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(on ? 0.3 : 0, this.ctx.currentTime, 0.05);
  }

  setSfx(on) {
    this.sfxOn = on;
    if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.05);
  }

  // ── building blocks ──
  tone(freq, dur, type = 'sine', vol = 0.2, delay = 0, slide = null, bus = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + Math.max(0, delay);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus || this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise(dur, vol = 0.3, ftype = 'lowpass', f0 = 1000, f1 = null, delay = 0, bus = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + Math.max(0, delay);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = ftype;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    f.Q.value = ftype === 'bandpass' ? 2.5 : 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(bus || this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  // ── sound effects ──
  get ok() { return this.ctx && this.sfxOn; }
  click()    { if (!this.ok) return; this.tone(720, 0.06, 'square', 0.07); }
  lane()     { if (!this.ok) return; this.noise(0.09, 0.05, 'bandpass', 1800, 900); }
  coin()     { if (!this.ok) return; this.tone(988, 0.07, 'square', 0.09); this.tone(1319, 0.16, 'square', 0.09, 0.06); }
  powerup()  { if (!this.ok) return; [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.18, i * 0.05)); }
  heart()    { if (!this.ok) return; [660, 880, 1320].forEach((f, i) => this.tone(f, 0.18, 'sine', 0.22, i * 0.08)); }
  nearMiss() { if (!this.ok) return; this.noise(0.28, 0.22, 'bandpass', 500, 3500); this.tone(1200, 0.1, 'triangle', 0.06, 0.05); }
  skid()     { if (!this.ok) return; this.noise(0.5, 0.18, 'bandpass', 2400, 1200); this.tone(900, 0.4, 'sawtooth', 0.03, 0, 700); }
  smash()    { if (!this.ok) return; this.noise(0.3, 0.45, 'bandpass', 1600, 300); this.tone(220, 0.2, 'square', 0.15, 0, 60); }
  crash()    { if (!this.ok) return; this.noise(0.8, 0.7, 'lowpass', 4000, 150); this.tone(110, 0.5, 'sawtooth', 0.35, 0, 30); this.noise(0.25, 0.3, 'highpass', 3000, null, 0.05); }
  nitro()    { if (!this.ok) return; this.noise(0.8, 0.35, 'bandpass', 250, 3000); this.tone(180, 0.7, 'sawtooth', 0.08, 0, 900); }
  shield()   { if (!this.ok) return; this.tone(300, 0.5, 'sine', 0.2, 0, 1200); this.tone(600, 0.4, 'triangle', 0.08, 0.05, 1800); }
  buy()      { if (!this.ok) return; this.tone(1318, 0.08, 'square', 0.12); this.tone(1760, 0.25, 'square', 0.12, 0.08); this.noise(0.15, 0.08, 'highpass', 6000, null, 0.08); }
  denied()   { if (!this.ok) return; this.tone(180, 0.12, 'sawtooth', 0.15); this.tone(140, 0.2, 'sawtooth', 0.15, 0.12); }
  beep(go)   { if (!this.ok) return; this.tone(go ? 880 : 440, go ? 0.4 : 0.15, 'square', 0.15); }
  levelComplete() { if (!this.ok) return; [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.2, i * 0.11)); }
  gameOver() { if (!this.ok) return; [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.3, 'sawtooth', 0.12, i * 0.2)); }
  star(i)    { if (!this.ok) return; this.tone(880 * Math.pow(1.26, i), 0.25, 'triangle', 0.2); }

  // ── engine hum (pitch follows speed) ──
  startEngine() {
    if (!this.ctx || this.engine) return;
    const ctx = this.ctx;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'square';
    o1.frequency.value = 55;
    o2.frequency.value = 27.6;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 400;
    const g = ctx.createGain();
    g.gain.value = 0;
    o1.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(this.sfxBus);
    o1.start();
    o2.start();
    g.gain.setTargetAtTime(0.045, ctx.currentTime, 0.3);
    this.engine = { o1, o2, f, g };
  }

  setEngine(n) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const freq = 45 + n * 120;
    this.engine.o1.frequency.setTargetAtTime(freq, t, 0.12);
    this.engine.o2.frequency.setTargetAtTime(freq * 0.502, t, 0.12);
    this.engine.f.frequency.setTargetAtTime(250 + n * 1500, t, 0.12);
  }

  muteEngine(m) {
    if (!this.engine) return;
    this.engine.g.gain.setTargetAtTime(m ? 0 : 0.045, this.ctx.currentTime, 0.1);
  }

  stopEngine() {
    if (!this.engine) return;
    const { o1, o2, g } = this.engine;
    const t = this.ctx.currentTime;
    g.gain.setTargetAtTime(0, t, 0.15);
    o1.stop(t + 0.8);
    o2.stop(t + 0.8);
    this.engine = null;
  }

  // ── music sequencer ──
  setMode(mode) { this.mode = mode; }

  startMusic() {
    this.wantMusic = true;
    if (!this.ctx || this.playing) return;
    this.playing = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stopMusic() {
    this.wantMusic = false;
    this.playing = false;
    clearInterval(this.timer);
  }

  schedule() {
    const bpm = this.mode === 'game' ? 126 : 100;
    const stepLen = 60 / bpm / 4; // 16th notes
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime, stepLen);
      this.nextTime += stepLen;
      this.step = (this.step + 1) % 64;
    }
  }

  playStep(step, t, stepLen) {
    const delay = t - this.ctx.currentTime;
    const s = step % 16;
    const ch = PROG[Math.floor(step / 16)];
    const game = this.mode === 'game';
    const mb = this.musicBus;

    // pad chord at the start of every bar
    if (s === 0) ch.forEach((n) => this.tone(mtof(n), stepLen * 15, 'triangle', 0.045, delay, null, mb));
    // bass: octave-bouncing eighth notes
    if (s % 2 === 0) this.tone(mtof(ch[0] - 12 + (s % 4 === 2 ? 12 : 0)), stepLen * 1.8, 'sawtooth', 0.14, delay, null, this.bassBus);
    // arpeggio
    const pattern = [0, 1, 2, 1, 0, 2, 1, 2];
    const note = ch[pattern[s % 8]] + 12 + (s >= 8 && game ? 12 : 0);
    if (game || s % 2 === 0) this.tone(mtof(note), stepLen * 1.5, 'square', 0.035, delay, null, this.arpBus);

    if (game) {
      if (s % 4 === 0) this.tone(150, 0.18, 'sine', 0.45, delay, 40, mb);                    // kick
      if (s === 4 || s === 12) this.noise(0.15, 0.16, 'highpass', 1500, null, delay, mb);     // snare
      if (s % 2 === 1) this.noise(0.04, 0.05, 'highpass', 8000, null, delay, mb);             // hi-hat
    }
  }
}

export const audio = new AudioEngine();
