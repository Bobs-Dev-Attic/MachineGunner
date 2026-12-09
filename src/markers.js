// Target markers: where a fire mission or an air strike was called, from the moment it's
// requested until the guns fire or the fighters arrive, fading away as that moment comes. A coloured smoke canister burns on the spot (red for the
// guns, yellow for the fighters) and the ground is outlined: the barrage's circle, or the strip
// the fighters will strafe with an arrow along their run. The minimap draws them too.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

const COL = { arty: 0xff4632, air: 0xffc83c };

/** A flat ribbon `w` wide along `pts` (x/z), laid on the ground. */
function ribbon(pts, w, closed) {
  const pos = [], idx = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n];
    const p0 = closed || i > 0 ? a : b, p1 = closed || i < n - 1 ? c : b;
    let dx = p1.x - p0.x, dz = p1.z - p0.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const nx = -dz * w / 2, nz = dx * w / 2;
    for (const s of [-1, 1]) {
      const x = b.x + nx * s, z = b.z + nz * s;
      pos.push(x, heightAt(x, z) + 0.35, z);
    }
  }
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n, a = i * 2, b = j * 2;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export class Markers {
  constructor(game) {
    this.game = game;
    this.list = [];
  }

  /** Mark a barrage: a circle `r` across round `c`. */
  arty(c, r) { return this.add('arty', c, { r }); }

  /** Mark a strafing run from `start` to `end`. */
  air(aim, start, end) { return this.add('air', aim, { start: start.clone(), end: end.clone() }); }

  add(kind, c, o) {
    const g = this.game;
    const mat = new THREE.MeshBasicMaterial({ color: COL[kind], transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
    const group = new THREE.Group();
    const pts = [];
    if (kind === 'arty') {
      for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; pts.push({ x: c.x + Math.cos(a) * o.r, z: c.z + Math.sin(a) * o.r }); }
      group.add(new THREE.Mesh(ribbon(pts, 1.1, true), mat));
      // A cross on the aim point.
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const q = [];
        for (let i = -4; i <= 4; i++) q.push({ x: c.x + dx * i * 0.6, z: c.z + dz * i * 0.6 });
        group.add(new THREE.Mesh(ribbon(q, 0.8, false), mat));
      }
    } else {
      const { start, end } = o;
      const dx = end.x - start.x, dz = end.z - start.z, L = Math.hypot(dx, dz) || 1;
      const ux = dx / L, uz = dz / L, nx = -uz * 7, nz = ux * 7;
      const corner = (t, s) => ({ x: start.x + ux * t + nx * s, z: start.z + uz * t + nz * s });
      // The strip's outline, a point every few metres so it follows the ground.
      for (const [t0, s0, t1, s1] of [[0, -1, L, -1], [L, -1, L, 1], [L, 1, 0, 1], [0, 1, 0, -1]]) {
        const m = Math.max(2, Math.round(Math.hypot((t1 - t0), (s1 - s0) * 7) / 3));
        for (let i = 0; i < m; i++) { const k = i / m; pts.push(corner(t0 + (t1 - t0) * k, s0 + (s1 - s0) * k)); }
      }
      group.add(new THREE.Mesh(ribbon(pts, 0.6, true), mat));
      // Chevrons down the middle, pointing the way the fighters will fly.
      for (let t = 12; t < L - 4; t += 16) {
        const q = [corner(t - 3, -0.45), corner(t, 0), corner(t - 3, 0.45)];
        group.add(new THREE.Mesh(ribbon(q, 0.6, false), mat));
      }
    }
    group.renderOrder = 2;
    g.scene.add(group);
    const m = { kind, pos: new THREE.Vector3(c.x, heightAt(c.x, c.z), c.z), ...o, group, mat, t: 0, smokeT: 0, until: Infinity };
    this.list.push(m);
    return m;
  }

  /** Fade marker `m` out as `job` (a fire mission or a sortie, whose `t` counts down the
   *  seconds to the guns firing or the fighters coming in) gets near: full at the request,
   *  gone when it goes. */
  follow(m, job) { if (m) { m.job = job; m.t0 = Math.max(0.5, job.t); } }

  /** Take the marker down `t` seconds from now. */
  expire(m, t) { if (m) m.until = m.t + t; }

  update(dt) {
    const g = this.game;
    for (const m of this.list) {
      m.t += dt;
      // How much is left of it: full at the request, nothing by the time the strike goes in.
      const left = m.job ? THREE.MathUtils.clamp(m.job.t / m.t0, 0, 1) : 1;
      m.fade = Math.min(m.fade ?? 1, left < 1 ? Math.pow(left, 0.7) : 1);
      if (m.t >= m.until) m.fade = Math.max(0, m.fade - dt * 2);
      m.mat.opacity = (0.35 + 0.3 * (0.5 + 0.5 * Math.sin(m.t * 5))) * m.fade;
      m.group.visible = m.fade > 0.01;
      // The smoke canister: a thick coloured plume rising off the spot, drifting with the wind,
      // thinning as it burns down.
      if ((m.smokeT -= dt) <= 0) {
        m.smokeT = 0.08;
        if (Math.random() > m.fade) continue;
        const c = m.kind === 'arty' ? (Math.random() < 0.7 ? 0xd8402e : 0xb83226) : (Math.random() < 0.7 ? 0xe8c440 : 0xc9a630);
        g.particles.smoke.spawn({ x: m.pos.x + (Math.random() - 0.5) * 0.4, y: m.pos.y + 0.3, z: m.pos.z + (Math.random() - 0.5) * 0.4 },
          { x: (Math.random() - 0.5) * 0.6, y: 4.5 + Math.random() * 2, z: (Math.random() - 0.5) * 0.6 }, 0.5 + Math.random() * 0.35, c, 6 + Math.random() * 3);
      }
    }
    for (const m of this.list) if (m.t >= m.until && m.fade <= 0) this.drop(m);
    this.list = this.list.filter((m) => !m.gone);
  }

  drop(m) {
    if (m.gone) return;
    m.gone = true;
    this.game.scene.remove(m.group);
    m.group.traverse((o) => o.geometry && o.geometry.dispose());
    m.mat.dispose();
  }

  /** A new battle (Game.systems). */
  reset() { this.clear(); }
  clear() { for (const m of this.list) this.drop(m); this.list = []; }
}
