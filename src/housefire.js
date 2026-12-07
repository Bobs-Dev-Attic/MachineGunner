// Burning buildings. A shell bursting at a house can set it alight (an incendiary almost always
// does), and on a night battle a house or two out on the field is already burning. The fire takes
// hold over a few seconds, then the whole shell of the house is ablaze: flames licking up inside
// the walls and out through the gaps, sparks and embers whirling up on the heat, a thick column of
// smoke lit orange from below. At night it lights the ground, the walls and the men round it far
// and wide. After a couple of minutes it burns down to a glowing, smoking ruin. The two biggest,
// nearest blazes get a light each (a fixed pair: the light count never changes).
import * as THREE from 'three';

const NL = 2;
const _p = new THREE.Vector3(), _c = new THREE.Color();
const FLAME = [0xff9a30, 0xff6a1a, 0xffc050], EMBER_LIGHT = new THREE.Color(0xa8300c), BLAZE = new THREE.Color(0xff7424);

export class HouseFires {
  constructor(game) {
    this.game = game;
    this.lights = [];
    for (let i = 0; i < NL; i++) {
      const l = new THREE.PointLight(0xff6a20, 0, 40, 1);
      game.scene.add(l);
      this.lights.push({ l, src: null, k: 0 });
    }
    this.reset();
  }

  /** A new battle or map: every house standing, nothing burning yet. */
  reset() {
    this.houses = (this.game.env.houses || []).map((h) => ({ ...h, burnT: -1, life: 0, k: 0, acc: 0, sacc: 0, eacc: 0 }));
    this.seeded = false; this.time = 0;
    for (const L of this.lights) { L.l.intensity = 0; L.src = null; L.k = 0; }
  }

  get burning() { return this.houses.filter((h) => h.burnT >= 0); }

  /** A point inside house `h`'s walls (u, v in -0.5..0.5). */
  inside(h, u, v, y, out) {
    const c = Math.cos(h.rot), s = Math.sin(h.rot), lx = u * h.L * 0.9, lz = v * h.W * 0.9;
    return out.set(h.x + lx * c + lz * s, h.y + y, h.z - lx * s + lz * c);
  }

  ignite(h, quiet = false) {
    if (h.burnT >= 0 || h.gone) return;
    h.burnT = 0; h.life = 110 + Math.random() * 90;
    const g = this.game;
    // Soot round the windows and gaps.
    if (g.marks) g.marks.blast(_p.set(h.x, h.y + 1, h.z), Math.max(h.L, h.W) * 0.6);
    if (!quiet && Math.hypot(h.x - g.playerPos.x, h.z - g.playerPos.z) < 200) g.notify('A building is on fire', 'info');
  }

  /** A shell: a house it bursts in or beside may catch. */
  blast(pos, radius, incendiary) {
    for (const h of this.houses) {
      if (h.burnT >= 0 || h.gone) continue;
      const d = Math.hypot(pos.x - h.x, pos.z - h.z) - Math.max(h.L, h.W) * 0.5;
      if (d > radius * 0.8) continue;
      if (Math.random() < (incendiary ? 0.9 : 0.35)) this.ignite(h);
    }
  }

  /** How strongly house `h` burns now (0..1): catching, ablaze, then dying to embers. */
  strength(h) {
    const t = h.burnT;
    if (t < 0) return 0;
    if (t < 8) return 0.15 + 0.85 * (t / 8) * (t / 8);
    if (t < h.life) return 1;
    return Math.max(0, 0.35 * (1 - (t - h.life) / 90));   // a glowing ruin
  }

  update(dt) {
    const g = this.game, w = g.weather, nk = g.nightDark();
    this.time += dt;
    // A night battle: somewhere out on the field a house is already burning.
    if (!this.seeded && this.houses.length && w.cur.night > 0.6) {
      this.seeded = true;
      const far = this.houses.filter((h) => h.z < -60).sort(() => Math.random() - 0.5);
      for (const h of far.slice(0, Math.random() < 0.5 ? 1 : 2)) { this.ignite(h, true); h.burnT = 8 + Math.random() * 30; }
    }
    const pp = g.playerPos;
    const rain = w.cur.rain;
    for (const h of this.houses) {
      if (h.burnT < 0) continue;
      h.burnT += dt * (1 + rain * 0.6);   // rain shortens it a little
      const k = (h.k = this.strength(h));
      if (k <= 0) { h.burnT = -1; h.gone = true; h.k = 0; continue; } // burnt out: a ruin that won't catch again
      const dist = Math.hypot(h.x - pp.x, h.z - pp.z), lod = dist > 220 ? 0.35 : 1;
      const blaze = h.burnT < h.life;
      // Flames inside the walls and above them.
      h.acc += dt * (blaze ? 46 : 8) * k * lod;
      while (h.acc >= 1) {
        h.acc--;
        const up = Math.random();
        this.inside(h, Math.random() - 0.5, Math.random() - 0.5, up * h.h * (blaze ? 1.1 : 0.3), _p);
        const big = blaze ? 0.35 + Math.random() * 0.45 : 0.15 + Math.random() * 0.15;
        g.particles.fire.spawn(_p, { x: (Math.random() - 0.5) * 0.8 + g.wind.x * 0.4, y: 2.2 + Math.random() * 2.8, z: (Math.random() - 0.5) * 0.8 + g.wind.z * 0.4 },
          big, FLAME[(Math.random() * 3) | 0], 0.5 + Math.random() * 0.5);
      }
      // Sparks and embers whirled up on the heat.
      h.eacc += dt * (blaze ? 10 : 2) * k * lod;
      while (h.eacc >= 1) {
        h.eacc--;
        this.inside(h, Math.random() - 0.5, Math.random() - 0.5, h.h * 0.8, _p);
        g.particles.fire.spawn(_p, { x: (Math.random() - 0.5) * 2 + g.wind.x, y: 5 + Math.random() * 6, z: (Math.random() - 0.5) * 2 + g.wind.z }, 0.05, 0xffb050, 1.4 + Math.random() * 1.2);
      }
      // The smoke column.
      h.sacc += dt * (blaze ? 7 : 3) * Math.max(0.4, k) * lod;
      while (h.sacc >= 1) {
        h.sacc--;
        this.inside(h, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, h.h, _p);
        g.particles.plume(_p, blaze ? 2.4 : 1.4, 0x1e1c1a);
      }
    }
    // Light the two biggest, nearest blazes. A light stays with its fire while that fire is
    // among the two; otherwise it fades out and moves on, so nothing pops.
    const top = this.houses.filter((h) => h.k > 0.02 && nk > 0.05)
      .map((h) => ({ h, s: h.k * (Math.max(h.L, h.W) / 8) / (1 + Math.hypot(h.x - pp.x, h.z - pp.z) / 60) }))
      .sort((a, b) => b.s - a.s).slice(0, NL).map((o) => o.h);
    for (const L of this.lights) {
      if (L.src && top.includes(L.src)) L.k = Math.min(1, L.k + dt * 2);
      else {
        L.k = Math.max(0, L.k - dt * 3);
        if (L.k <= 0) L.src = top.find((h) => !this.lights.some((o) => o.src === h)) || null;
      }
    }
    this.lights.forEach((L, i) => {
      const h = L.src, l = L.l;
      if (!h) { l.intensity = 0; return; }
      const t = this.time + i * 2.3;
      const flick = 0.74 + 0.14 * Math.sin(t * 4.1) + 0.08 * Math.sin(t * 11.3 + 1) + 0.06 * Math.sin(t * 27.7) * Math.sin(t * 1.9);
      const size = Math.max(h.L, h.W) / 8;
      // Above the walls, so the light spills out over the ground round the house.
      this.inside(h, Math.sin(t * 1.3) * 0.1, Math.cos(t * 1.7) * 0.1, h.h + 1.2 + Math.sin(t * 3.1) * 0.4, l.position);
      l.intensity = nk * L.k * h.k * flick * (16 + size * 22);
      l.distance = (22 + size * 26) * (0.55 + 0.45 * h.k) * (0.6 + 0.4 * nk);
      l.color.copy(EMBER_LIGHT).lerp(BLAZE, Math.min(1, h.k * 1.4)).lerp(_c.setHex(0xffb060), (flick - 0.74) * 1.4 * h.k);
    });
  }
}
