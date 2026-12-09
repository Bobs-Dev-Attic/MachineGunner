// Cover. Attackers don't just run at the guns: they dash from one piece of cover to the next,
// throwing themselves down behind a tree, a fallen log, a wrecked or burning vehicle, the wall of
// a house or into a shell hole, and they follow behind advancing tanks and jeeps. Each spot is on
// the far side of the cover from the nest they're attacking, so our bullets have to go through
// the cover first (the bullet trace stops on trunks, walls and hulks). A man behind solid cover,
// down in a hole or lying flat also takes less from a blast nearby.
import * as THREE from 'three';
import { craters } from './terrain.js';

// How much a blast is softened by each kind of cover between it and the man (multiplies the
// distance it is effective at).
const SHIELD = { house: 0.45, wreck: 0.5, vehicle: 0.5, wall: 0.5, log: 0.65, tree: 0.75, hole: 0.55 };

export class Cover {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.t = 0;
  }

  /** A new battle (Game.systems): rebuild the list on the next update. */
  reset() { this.t = 0; }

  /** Rebuild the list of cover on the field (trees fall, vehicles move and burn out). */
  refresh() {
    const g = this.game, out = this.list;
    out.length = 0;
    const add = (key, kind, x, z, r) => { if (z < 2 && z > -170) out.push({ key, kind, x, z, r }); };
    for (const t of g.env.trees || []) add(t, t.alive ? 'tree' : 'log', t.pos.x, t.pos.z, t.alive ? 0.45 : 0.7);
    for (const h of g.env.houses || []) add(h, 'house', h.x, h.z, Math.max(h.L, h.W) * 0.5);
    for (const w of g.env.wrecks || []) add(w, 'wreck', w.x, w.z, 1.8);
    for (const w of g.env.walls || []) add(w, 'wall', w.x, w.z, 0.3); // terrace walls
    for (const v of g.vehicles) {
      if (v.wreck && v.group) add(v, 'wreck', v.group.position.x, v.group.position.z, v.kind === 'tank' ? 2.2 : 1.5);
      else if (v.alive && v.pos && (v.kind === 'tank' || v.kind === 'jeep')) add(v, 'vehicle', v.pos.x, v.pos.z, v.kind === 'tank' ? 2.4 : 1.6);
    }
    for (const gl of g.gliders ? g.gliders.hulks() : []) if (!gl.alive) add(gl, 'wreck', gl.pos.x, gl.pos.z, 2.2);
    for (const c of craters) if (!c.pond) add(c, 'hole', c.x, c.z, 0);
  }

  update(dt) {
    if ((this.t -= dt) <= 0) { this.t = 1; this.refresh(); }
    // Moving vehicles: keep their spots up to date between refreshes.
    for (const c of this.list) if (c.kind === 'vehicle') { c.x = c.key.pos.x; c.z = c.key.pos.z; if (!c.key.alive) c.kind = 'wreck'; }
  }

  /** Where to crouch behind `c` against fire from `T`: on its far side (in a hole: the middle,
   *  a little toward the nest side of the bottom). */
  spot(c, T, out) {
    const dx = c.x - T.x, dz = c.z - T.z, d = Math.hypot(dx, dz) || 1;
    if (c.kind === 'hole') return out.set(c.x - dx / d * 0.6, 0, c.z - dz / d * 0.6);
    // Behind a moving vehicle stay a little further back, out of its tracks.
    const back = c.r + (c.kind === 'vehicle' ? 2 : 0.75);
    out.set(c.x + dx / d * back, 0, c.z + dz / d * back);
    // A hull is longer than it is wide: keep the spot outside it, a man's width clear.
    if (c.key && c.key.pushOut && c.key.half) c.key.pushOut(out, 0.45);
    return out;
  }

  /** The best cover for man `e` to dash to: toward the nest at `T` by at least `minGain` m and
   *  no more than `maxD` m away, not one he has just used, and not already crowded. */
  pick(e, T, maxD, minGain) {
    const g = this.game, here = Math.hypot(e.pos.x - T.x, e.pos.z - T.z);
    const used = e.covUsed || (e.covUsed = new Set());
    let best = null, bs = Infinity;
    const s = new THREE.Vector3();
    for (const c of this.list) {
      if (used.has(c.key)) continue;
      if (Math.abs(c.x - e.pos.x) > maxD || Math.abs(c.z - e.pos.z) > maxD) continue;
      this.spot(c, T, s);
      const d = Math.hypot(s.x - e.pos.x, s.z - e.pos.z);
      if (d > maxD || d < 1.2) continue;
      const gain = here - Math.hypot(s.x - T.x, s.z - T.z);
      if (gain < minGain) continue;
      // Not into the stream, and not too crowded (a house takes more men than a tree).
      const room = c.kind === 'house' ? 5 : c.kind === 'hole' ? 3 : c.kind === 'tree' ? 1 : 2;
      let n = 0;
      for (const o of g.enemies) if (o !== e && o.alive && (o.cov === c || o.inCover === c)) n++;
      if (n >= room) continue;
      // Solid cover is worth a longer run.
      const solid = c.kind === 'house' || c.kind === 'wreck' || c.kind === 'vehicle' ? 4 : c.kind === 'hole' || c.kind === 'log' ? 2 : 0;
      const sc = d - gain * 0.35 - solid;
      if (sc < bs) { bs = sc; best = c; }
    }
    return best;
  }

  /** How much cover man `e` has from a blast at `pos`: a factor on the distance the blast
   *  works at (1: none). Lying flat, down in a hole, or behind something solid. */
  shield(e, pos) {
    let k = e.prone ? 0.6 : 1;
    const ex = e.pos.x, ez = e.pos.z;
    const bx = ex - pos.x, bz = ez - pos.z, bl = Math.hypot(bx, bz);
    if (bl < 0.8) return k;           // right on top of him: nothing helps
    let best = 1;
    for (const c of this.list) {
      if (Math.abs(c.x - ex) > 6 || Math.abs(c.z - ez) > 6) continue;
      if (c.kind === 'hole') {
        // Down in a hole: safe from anything that doesn't land in it too.
        const r = c.key.r || 3;
        if (Math.hypot(ex - c.x, ez - c.z) < r * 0.8 && Math.hypot(pos.x - c.x, pos.z - c.z) > r) best = Math.min(best, SHIELD.hole);
        continue;
      }
      // Is the cover between the blast and him (and close to him)?
      const cx = c.x - pos.x, cz = c.z - pos.z;
      const along = (cx * bx + cz * bz) / bl;
      if (along <= 0 || along >= bl) continue;
      const lat = Math.abs(cx * bz - cz * bx) / bl;
      if (lat < c.r + 0.35 && bl - along < c.r + 3) best = Math.min(best, SHIELD[c.kind] || 1);
    }
    return k * best;
  }
}
