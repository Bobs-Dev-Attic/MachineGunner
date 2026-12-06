// All sounds synthesised with WebAudio: no asset files needed.
export class Audio {
  constructor() { this.ctx = null; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  _noise(dur, { freq = 1000, q = 1, type = 'lowpass', gain = 1, attack = 0.002, decay = dur, pan = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    let node = g;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    src.connect(f); f.connect(g); node.connect(this.master);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }
  _tone(freq, dur, { type = 'sine', gain = 0.3, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  mgShot() {
    this._noise(0.12, { freq: 2200 + Math.random() * 600, gain: 0.55, decay: 0.09 });
    this._noise(0.25, { freq: 380, gain: 0.7, decay: 0.2 });
    this._tone(110, 0.08, { type: 'square', gain: 0.12, slide: -60 });
  }
  rifle(dist, pan) {
    const v = Math.max(0.03, 0.35 - dist / 400);
    this._noise(0.4, { freq: 900 - dist * 3, gain: v, decay: 0.35, pan, delay: dist / 340 });
  }
  impact(dist) {
    if (dist > 60) return;
    this._noise(0.05, { freq: 3000, type: 'bandpass', gain: 0.05, decay: 0.04 });
  }
  whiz() { this._noise(0.18, { freq: 2600, q: 6, type: 'bandpass', gain: 0.25, attack: 0.05, decay: 0.18, pan: Math.random() * 2 - 1 }); }
  hitMarker() { this._tone(1400, 0.05, { type: 'triangle', gain: 0.08 }); }
  explosion(dist = 30, pan = 0) {
    const v = Math.max(0.15, 1.2 - dist / 120);
    const delay = dist / 340;
    this._noise(1.8, { freq: 160, gain: v, decay: 1.6, pan, delay });
    this._noise(0.5, { freq: 1200, gain: v * 0.5, decay: 0.4, pan, delay });
    this._tone(60, 0.9, { gain: v * 0.6, slide: -30, delay });
  }
  whistle() { this._tone(1600, 1.3, { type: 'sine', gain: 0.06, slide: -900 }); }
  reload() {
    this._noise(0.08, { freq: 3500, type: 'bandpass', q: 3, gain: 0.3, decay: 0.06 });
    this._noise(0.08, { freq: 2500, type: 'bandpass', q: 3, gain: 0.3, decay: 0.06, delay: 0.35 });
    this._noise(0.1, { freq: 1800, type: 'bandpass', q: 3, gain: 0.4, decay: 0.08, delay: 1.4 });
    this._noise(0.1, { freq: 3000, type: 'bandpass', q: 3, gain: 0.4, decay: 0.08, delay: 2.2 });
  }
  flame(dist) {
    const v = Math.max(0.04, 0.4 - dist / 60);
    this._noise(0.22, { freq: 420 + Math.random() * 200, gain: v, attack: 0.03, decay: 0.2 });
    this._noise(0.18, { freq: 2600, type: 'bandpass', q: 0.8, gain: v * 0.25, attack: 0.02, decay: 0.15 });
  }
  overheat() { this._noise(1.2, { freq: 6000, type: 'highpass', gain: 0.15, attack: 0.05, decay: 1.1 }); }
  hurt() { this._tone(180, 0.25, { type: 'sawtooth', gain: 0.12, slide: -80 }); this._noise(0.15, { freq: 600, gain: 0.3, decay: 0.12 }); }
  whistleBlow() { this._tone(2300, 0.5, { type: 'square', gain: 0.05 }); this._tone(2300, 0.6, { type: 'square', gain: 0.05, delay: 0.6 }); }
}
