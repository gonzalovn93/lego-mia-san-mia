// LEGO Strikers 5v5 — fully procedural Web Audio synth (no audio files).
const VOWELS = { i: [300, 2300], a: [800, 1250], e: [500, 1900], o: [500, 900] };

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('msm-muted') === '1';
    this.crowdLevel = 0.08;
    this.crowdTarget = 0.08;
  }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = this.ctx = new AC();
      this.comp = ctx.createDynamicsCompressor();
      this.comp.threshold.value = -14; this.comp.ratio.value = 4;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.comp); this.comp.connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.startCrowd();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('msm-muted', m ? '1' : '0');
    if (this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(m ? 0 : 0.8, t, 0.03);
      if (m) this.master.gain.setValueAtTime(0, t + 0.2);
    }
  }
  toggleMute() { this.setMuted(!this.muted); return this.muted; }

  noise(dur, t0 = 0) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const off = Math.random() * 1.5;
    src.start(this.ctx.currentTime + Math.max(0, t0), off, dur + 0.1);
    return src;
  }

  env(g, t, a, peak, hold, rel) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.setValueAtTime(Math.max(0.0002, peak), t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
  }

  // ---------- ambience ----------
  startCrowd() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600;
    this.crowdFilter = lp;
    this.crowdGain = ctx.createGain(); this.crowdGain.gain.value = this.crowdLevel;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.23;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.02;
    lfo.connect(lfoG); lfoG.connect(this.crowdGain.gain);
    src.connect(bp); bp.connect(lp); lp.connect(this.crowdGain); this.crowdGain.connect(this.master);
    src.start(); lfo.start();
  }

  update(dt) {
    if (!this.ctx || !this.crowdGain) return;
    this.crowdTarget += (0.08 - this.crowdTarget) * (1 - Math.exp(-0.6 * dt));
    this.crowdLevel += (this.crowdTarget - this.crowdLevel) * (1 - Math.exp(-6 * dt));
    const t = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(this.crowdLevel, t, 0.05);
    this.crowdFilter.frequency.setTargetAtTime(1200 + this.crowdLevel * 6000, t, 0.1);
  }

  crowdSwell(amount = 0.25) { this.crowdTarget = Math.max(this.crowdTarget, amount); }

  // ---------- Core SFX ----------
  whistle(kind = 'short') {
    if (!this.ctx) return;
    const pattern = kind === 'long' ? [[0, 0.9]] : kind === 'triple' ? [[0, 0.35], [0.5, 0.35], [1.0, 1.1]] : kind === 'double' ? [[0, 0.25], [0.35, 0.6]] : [[0, 0.42]];
    for (const [off, dur] of pattern) {
      const t = this.ctx.currentTime + off;
      const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 2950;
      const o2 = this.ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 3010;
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = 38;
      const lfoG = this.ctx.createGain(); lfoG.gain.value = 140;
      lfo.connect(lfoG); lfoG.connect(o.frequency); lfoG.connect(o2.frequency);
      const g = this.ctx.createGain(); this.env(g, t, 0.015, 0.22, dur, 0.06);
      const n = this.noise(dur + 0.1, off);
      const nb = this.ctx.createBiquadFilter(); nb.type = 'bandpass'; nb.frequency.value = 3000; nb.Q.value = 3;
      const ng = this.ctx.createGain(); this.env(ng, t, 0.01, 0.08, dur, 0.05);
      o.connect(g); o2.connect(g); g.connect(this.master);
      n.connect(nb); nb.connect(ng); ng.connect(this.master);
      for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + dur + 0.15); }
    }
  }

  // Ascending pitch + shimmer as Strikers ball-charge climbs!
  brickClick(vol = 1, charge = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const pitch = 1 + Math.min(3, charge) * 0.24;
    for (const [off, f] of [[0, 3600], [0.022, 2600]]) {
      const n = this.noise(0.03, off);
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * Math.min(1.6, pitch); bp.Q.value = 5;
      const g = this.ctx.createGain(); this.env(g, t + off, 0.001, 0.52 * vol, 0.004, 0.025);
      n.connect(bp); bp.connect(g); g.connect(this.master);
    }
    const o = this.ctx.createOscillator(); o.type = charge > 1 ? 'triangle' : 'square';
    o.frequency.setValueAtTime(1600 * pitch, t); o.frequency.exponentialRampToValueAtTime(850 * pitch, t + 0.05);
    const og = this.ctx.createGain(); this.env(og, t, 0.001, (0.06 + charge * 0.04) * vol, 0.015, 0.04);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 0.09);
  }

  kickThud(power = 0.5) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    const g = this.ctx.createGain(); this.env(g, t, 0.002, 0.26 + power * 0.5, 0.02, 0.12);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.2);
    const n = this.noise(0.05);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const ng = this.ctx.createGain(); this.env(ng, t, 0.001, 0.2 * power + 0.05, 0.005, 0.04);
    n.connect(lp); lp.connect(ng); ng.connect(this.master);
  }

  bigHit() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.18);
    const g = this.ctx.createGain(); this.env(g, t, 0.002, 0.72, 0.03, 0.16);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.24);
    this.brickClick(1.1, 0.5);
    this.crowdSwell(0.28);
  }

  electricZap() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(110, t);
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 55;
    const lg = this.ctx.createGain(); lg.gain.value = 420;
    lfo.connect(lg); lg.connect(o.frequency);
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 2.5;
    const g = this.ctx.createGain(); this.env(g, t, 0.005, 0.36, 0.22, 0.25);
    o.connect(bp); bp.connect(g); g.connect(this.master);
    o.start(t); lfo.start(t); o.stop(t + 0.5); lfo.stop(t + 0.5);
    this.crowdSwell(0.35);
  }

  dekeWhoosh(perfect = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const n = this.noise(0.18);
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2;
    bp.frequency.setValueAtTime(600, t); bp.frequency.exponentialRampToValueAtTime(2400, t + 0.15);
    const g = this.ctx.createGain(); this.env(g, t, 0.01, 0.25, 0.05, 0.12);
    n.connect(bp); bp.connect(g); g.connect(this.master);
    if (perfect) this.chime([587, 880, 1175], 0.06);
  }

  chime(notes, step = 0.07, vol = 0.18) {
    if (!this.ctx) return;
    notes.forEach((f, i) => {
      const t = this.ctx.currentTime + i * step;
      const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = this.ctx.createGain(); this.env(g, t, 0.005, vol, 0.05, 0.18);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.28);
    });
  }

  itemPickup(isOrb = false) {
    if (isOrb) this.chime([523, 659, 784, 1046], 0.06, 0.22);
    else this.chime([440, 554, 659], 0.06, 0.18);
  }

  itemUse(type) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (type === 'shell') {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(920, t + 0.18);
      const g = this.ctx.createGain(); this.env(g, t, 0.005, 0.22, 0.08, 0.14);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.28);
    } else if (type === 'turbo') {
      this.chime([440, 587, 880, 1175], 0.045, 0.18);
    } else if (type === 'trap') {
      this.brickClick(1.2, 2);
    } else if (type === 'mega') {
      this.chime([261, 329, 392, 523, 659], 0.06, 0.24);
    } else if (type === 'freeze') {
      this.chime([1568, 1318, 1046, 2093], 0.04, 0.2);
    }
  }

  legoStep() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(1180, t + 0.12);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.24);
    const g = this.ctx.createGain(); this.env(g, t, 0.005, 0.3, 0.1, 0.16);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.3);
    this.brickClick(1.2, 1);
  }

  hyperCharge() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(760, t + 0.75);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    const g = this.ctx.createGain(); this.env(g, t, 0.05, 0.24, 0.55, 0.2);
    o.connect(lp); lp.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.85);
    this.crowdSwell(0.42);
  }

  hyperBoom() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.45);
    const g = this.ctx.createGain(); this.env(g, t, 0.005, 0.85, 0.12, 0.35);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.55);
    const n = this.noise(0.35);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2800, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.35);
    const ng = this.ctx.createGain(); this.env(ng, t, 0.005, 0.55, 0.08, 0.28);
    n.connect(lp); lp.connect(ng); ng.connect(this.master);
    this.crowdSwell(0.5);
  }

  postTonk() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [f, v] of [[620, 0.3], [1310, 0.12], [2150, 0.06]]) {
      const o = this.ctx.createOscillator(); o.frequency.value = f;
      const g = this.ctx.createGain(); this.env(g, t, 0.002, v, 0.01, 0.5);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.6);
    }
    this.crowdSwell(0.3);
  }

  netSwish(v = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const n = this.noise(0.4);
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.5;
    bp.frequency.setValueAtTime(2400, t); bp.frequency.exponentialRampToValueAtTime(500, t + 0.35);
    const g = this.ctx.createGain(); this.env(g, t, 0.01, 0.25 * Math.min(1, v), 0.05, 0.3);
    n.connect(bp); bp.connect(g); g.connect(this.master);
  }

  tackleThud() { this.kickThud(0.7); this.brickClick(0.7); }

  saveOoh() {
    if (!this.ctx) return;
    this.crowdSwell(0.32);
    this.chantSyllable(this.ctx.currentTime, 180, 'o', 0.7, 0.09);
  }

  chantSyllable(t, freq, vowel, dur, vol = 0.12) {
    const [f1, f2] = VOWELS[vowel] || VOWELS.a;
    const sum = this.ctx.createGain(); sum.gain.value = 1;
    const b1 = this.ctx.createBiquadFilter(); b1.type = 'bandpass'; b1.frequency.value = f1; b1.Q.value = 6;
    const b2 = this.ctx.createBiquadFilter(); b2.type = 'bandpass'; b2.frequency.value = f2; b2.Q.value = 8;
    const g = this.ctx.createGain(); this.env(g, t, 0.04, vol, dur * 0.7, dur * 0.35);
    sum.connect(b1); sum.connect(b2); b1.connect(g); b2.connect(g); g.connect(this.master);
    for (let i = 0; i < 6; i++) {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = freq * (1 + (Math.random() - 0.5) * 0.03) * (i % 3 === 0 ? 0.5 : 1);
      o.connect(sum); o.start(t); o.stop(t + dur + 0.4);
    }
  }

  clap(t, vol = 0.25) {
    const n = this.noise(0.08, t - this.ctx.currentTime);
    const hp = this.ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1500; hp.Q.value = 0.8;
    const g = this.ctx.createGain(); this.env(g, t, 0.002, vol, 0.01, 0.07);
    n.connect(hp); hp.connect(g); g.connect(this.master);
  }

  horn(t, dur = 1.4, vol = 0.18, freqs = [87.3, 110, 130.8, 174.6, 220]) {
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 2;
    const g = this.ctx.createGain(); this.env(g, t, 0.08, vol, dur, 0.4);
    lp.connect(g); g.connect(this.master);
    const vib = this.ctx.createOscillator(); vib.frequency.value = 5.5;
    const vg = this.ctx.createGain(); vg.gain.value = 1.5;
    vib.connect(vg); vib.start(t); vib.stop(t + dur + 0.6);
    for (const f of freqs) {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      vg.connect(o.frequency);
      o.connect(lp); o.start(t); o.stop(t + dur + 0.6);
    }
  }

  goalCelebration(teamObj, isHome, isHyper = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freqs = teamObj?.stadium?.hornFreqs || [87.3, 110, 130.8, 174.6, 220];
    this.crowdTarget = isHyper ? 0.65 : 0.55; this.crowdLevel = 0.42;
    if (isHome) {
      this.horn(t + 0.05, 1.15, isHyper ? 0.24 : 0.18, freqs);
      this.horn(t + 1.45, 1.55, isHyper ? 0.24 : 0.18, freqs);
      if (teamObj?.key === 'FCB') {
        // Signature "MI-A SAN MI-A!" chant
        const notes = [[0, 262, 'i', 0.2], [0.25, 262, 'a', 0.2], [0.5, 330, 'a', 0.42], [1.0, 294, 'i', 0.2], [1.25, 262, 'a', 0.5]];
        for (let rep = 0; rep < 2; rep++) {
          const base = t + 3.2 + rep * 2.0;
          for (const [off, f, v, d] of notes) this.chantSyllable(base + off, f, v, d, 0.14);
          for (const off of [1.75, 1.9]) this.clap(base + off, 0.3);
        }
      } else {
        // Universal stadium "O-LÉ O-LÉ!" chant
        const notes = [[0, 220, 'o', 0.28], [0.35, 294, 'e', 0.38], [0.85, 262, 'o', 0.28], [1.2, 330, 'e', 0.5]];
        const base = t + 3.1;
        for (const [off, f, v, d] of notes) this.chantSyllable(base + off, f, v, d, 0.14);
        for (const off of [1.75, 1.95]) this.clap(base + off, 0.3);
      }
    } else {
      this.horn(t + 0.05, 0.85, 0.11, freqs);
      this.chantSyllable(t + 0.2, 140, 'o', 1.4, 0.08);
    }
  }
}
