// Light from explosions. Each blast throws a hard white-orange flash across the ground, the
// sandbags and the men round it, then sinks to a flickering red glow as the fireball burns out.
// At night it reaches far: a shell landing out in the dark lights up the field for a moment, and
// blasts too far off to light anything still glow on the low cloud and the horizon. The fires the
// blasts leave behind go on glowing on the ground nearby. A fixed set of lights: the number of
// lights never changes, so no shader is ever rebuilt mid-fight.
import * as THREE from 'three';

const NB = 4;     // blasts lit at once
const NF = 2;     // small fires lit at once (the ones nearest the player)
const NV = 3;     // burning vehicles and wrecks lit at once (the biggest and nearest)
const HOT = new THREE.Color(0xffe2b0), MID = new THREE.Color(0xff8a30), EMBER = new THREE.Color(0xb8380e);
const _c = new THREE.Color();

export class BoomLights {
  constructor(game) {
    this.game = game;
    this.booms = [];
    for (let i = 0; i < NB; i++) {
      const l = new THREE.PointLight(0xff9a40, 0, 40, 1);
      game.scene.add(l);
      this.booms.push({ l, t: 99, size: 1, life: 1, muzzle: false, seed: Math.random() * 10 });
    }
    this.fires = [];
    for (let i = 0; i < NF; i++) {
      const l = new THREE.PointLight(0xff7a2a, 0, 16, 1);
      game.scene.add(l);
      this.fires.push(l);
    }
    // Burning vehicles and wrecks: bigger, flickering lights that throw the flames' glow wide.
    this.vlights = [];
    for (let i = 0; i < NV; i++) {
      const l = new THREE.PointLight(0xff6a1e, 0, 30, 1);
      game.scene.add(l);
      this.vlights.push({ l, src: null, cur: null, k: 0 });
    }
    this.sky = 0;      // warm glow on the sky and fog from blasts out in the dark (0..1)
    this.time = 0;
  }

  /** Every light this owns (for the quality setting). */
  get lights() { return [...this.booms.slice(1).map((b) => b.l), ...this.fires, ...this.vlights.slice(1).map((v) => v.l)]; }

  /** A new battle (Game.systems). */
  reset() { this.clear(); }

  clear() {
    for (const b of this.booms) { b.t = 99; b.l.intensity = 0; }
    for (const l of this.fires) l.intensity = 0;
    for (const v of this.vlights) { v.l.intensity = 0; v.src = null; v.cur = null; v.k = 0; }
    this.sky = 0;
  }

  /** A blast at `pos`; `size` about 1 for a shell. `muzzle`: a gun's flash, short and without embers. */
  flash(pos, size = 1, muzzle = false) {
    // Take the light that has burned down furthest (or the one furthest away, if all are bright).
    let best = this.booms[0], bs = -Infinity;
    const pp = this.game.playerPos;
    for (const b of this.booms) {
      const s = b.t / b.life + (b.l.position.distanceTo(pp) > 1 ? b.l.position.distanceTo(pp) * 0.002 : 0);
      if (s > bs) { bs = s; best = b; }
    }
    best.t = 0; best.size = size; best.muzzle = muzzle;
    best.life = muzzle ? 0.25 : 1.1 + size * 0.5;
    best.l.position.set(pos.x, pos.y + 2.2, pos.z);
    // A blast out of reach of the light still glows on the sky at night.
    const nk = this.game.nightDark(), d = pos.distanceTo(pp);
    if (!muzzle) this.sky = Math.min(1, this.sky + nk * size * THREE.MathUtils.clamp(1.2 - d / 260, 0.25, 1) * 0.55);
  }

  update(dt) {
    const g = this.game, nk = g.nightDark();
    this.time += dt;
    for (const b of this.booms) {
      b.t += dt;
      const l = b.l;
      if (b.t >= b.life) { l.intensity = 0; continue; }
      const u = b.t / b.life;
      // The flash, then the fireball burning down; a flicker in the embers.
      const flash = Math.exp(-b.t * (b.muzzle ? 30 : 14));
      const burn = b.muzzle ? 0 : (1 - u) * (1 - u) * 0.35;
      const flick = 0.75 + 0.25 * Math.sin(this.time * 37 + b.seed) * Math.sin(this.time * 23.3 + b.seed * 2);
      // Reduce flashing (Options): the bright first instant is held down; the fire still glows.
      const k = flash * (g.opts.calm ? 0.25 : 1) + burn * flick;
      // Bright enough to see by day, far stronger (and reaching further) in the dark.
      l.intensity = k * b.size * (14 + nk * 70);
      l.distance = (18 + nk * 52) * Math.sqrt(b.size) * (b.muzzle ? 0.7 : 1);
      _c.copy(EMBER).lerp(MID, Math.min(1, burn * 4)).lerp(HOT, Math.min(1, flash * 1.3));
      l.color.copy(_c);
    }
    this.sky *= Math.pow(0.06, dt);

    if (nk > 0.05) this.updateBurning(dt, nk);
    else { for (const v of this.vlights) { v.l.intensity = 0; v.src = null; v.k = 0; } }

    // The small fires the blasts left: light the two nearest the player, at night and dusk.
    const pp = g.playerPos;
    let a = null, ad = Infinity, b = null, bd = Infinity;
    if (nk > 0.05) {
      for (const f of g.fires) {
        if ((f.kind && f.kind !== 'fire') || f.follow || f.scale >= 1) continue;   // the big ones have their own lights
        const d = (f.pos.x - pp.x) ** 2 + (f.pos.z - pp.z) ** 2;
        if (d < ad) { b = a; bd = ad; a = f; ad = d; } else if (d < bd) { b = f; bd = d; }
      }
    }
    [[a, ad], [b, bd]].forEach(([f, d], i) => {
      const l = this.fires[i];
      if (!f || d > 9e4) { l.intensity = 0; return; }
      const fade = Math.min(1, f.life / 3);
      const flick = 0.7 + 0.3 * Math.sin(this.time * 19 + i * 3) * Math.sin(this.time * 7.7 + i);
      l.position.set(f.pos.x, f.pos.y + 1.2, f.pos.z);
      l.intensity = nk * fade * flick * (4 + Math.min(f.scale, 1.5) * 6);
      l.distance = 8 + Math.min(f.scale, 1.5) * 10;
    });
  }

  /** What is burning big: wrecks and burning vehicles (the fires that follow them, the
   *  burning hulks on the map, a vehicle on fire before it goes up, the embers of a burnt-out
   *  wreck). Each gets a score: bigger and nearer is more worth lighting. */
  burningSources() {
    const g = this.game, pp = g.playerPos, out = this._src || (this._src = []);
    out.length = 0;
    const add = (key, x, y, z, size, k) => {
      const d = Math.hypot(x - pp.x, z - pp.z);
      if (d > 260 || k <= 0.01) return;
      out.push({ key, x, y, z, size, k, score: size * k / (1 + d / 45) });
    };
    for (const f of g.fires) {
      if ((f.kind && f.kind !== 'fire') || !(f.follow || f.scale >= 1)) continue;
      add(f, f.pos.x, f.pos.y + (f.follow ? 1.6 : 0.6), f.pos.z, Math.min(1.6, f.scale), Math.min(1, f.life / 4));
    }
    for (const v of g.vehicles) {
      if (v.alive && v.burning) add(v, v.pos.x, v.pos.y + 1.4, v.pos.z, 0.85, 1);
      else if (!v.alive && v.wreck && !v.done) {
        // Once the flames die the hulk smoulders red for a minute or two.
        v.emberT = (v.emberT || 0);
        const flames = g.fires.some((f) => f.follow === v.group && f.life > 2);
        if (!flames) add(v, v.group.position.x, v.group.position.y + 1, v.group.position.z, 0.6, Math.max(0, 1 - v.emberT / 120) * 0.45);
      }
    }
    out.sort((p, q) => q.score - p.score);
    return out;
  }

  updateBurning(dt, nk) {
    const g = this.game;
    for (const v of g.vehicles) if (!v.alive && v.wreck && !g.fires.some((f) => f.follow === v.group && f.life > 2)) v.emberT = (v.emberT || 0) + dt;
    const src = this.burningSources(), top = src.slice(0, NV);
    // A light keeps its fire while that fire stays among the brightest; otherwise it fades out
    // and moves to one that has no light yet, so nothing pops.
    for (const vl of this.vlights) {
      const cur = vl.src && top.find((s) => s.key === vl.src);
      if (cur) { vl.cur = cur; vl.k = Math.min(1, vl.k + dt * 2); continue; }
      vl.k = Math.max(0, vl.k - dt * 3);
      if (vl.k <= 0) {
        const free = top.find((s) => !this.vlights.some((o) => o.src === s.key));
        vl.src = free ? free.key : null; vl.cur = free || null;
      }
    }
    for (let i = 0; i < this.vlights.length; i++) {
      const vl = this.vlights[i], s = vl.cur, l = vl.l;
      if (!s || !vl.src) { l.intensity = 0; continue; }
      // Flames leap and sag: a slow roll and a fast flutter, and the light dances with them.
      const t = this.time + i * 3.1;
      const flick = 0.72 + 0.16 * Math.sin(t * 5.3) + 0.08 * Math.sin(t * 13.7 + 1) + 0.06 * Math.sin(t * 31.1 + 2) * Math.sin(t * 2.3);
      l.position.set(s.x + Math.sin(t * 3.7) * 0.25, s.y + 0.3 * Math.sin(t * 4.9), s.z + Math.cos(t * 2.9) * 0.25);
      l.intensity = nk * vl.k * s.k * flick * (9 + s.size * 16);
      l.distance = (12 + s.size * 20) * (0.6 + 0.4 * nk);
      // Bright orange in a big blaze; dull red in the embers.
      l.color.copy(EMBER).lerp(MID, Math.min(1, s.k * 1.2)).lerp(_c.setHex(0xffb060), (flick - 0.72) * 1.5 * s.k);
    }
  }
}
