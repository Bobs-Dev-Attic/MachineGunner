// Spent brass and belt links piling up round the guns. Every round fired throws out a hot
// casing (and every other round a steel link from the belt); it tumbles, bounces off the
// ground with a tinkle and settles, and there it stays. Where they keep landing they heap up
// into a little drift of brass that slides out sideways as it grows, so after a long fight
// each nest sits in its own spill of empties. The oldest are tidied away once there are many.
import * as THREE from 'three';
import { heightAt, waterLevel } from './terrain.js';

const N = 2400;          // brass on the ground (and in the air)
const NL = 1000;         // belt links
const CELL = 0.09;       // the pile's grid (m)
const STEP = 0.0055;     // how much each casing raises its cell
const MAX_H = 0.14;      // how high a pile gets before brass slides off it
const R = 0.0075;        // casing radius (a touch over life size, so they read at a glance)
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _ax = new THREE.Vector3(), _c = new THREE.Color();
const Y = new THREE.Vector3(0, 1, 0);

export class Casings {
  constructor(game) {
    this.game = game;
    // A casing: a brass tube with a slight neck. Lying flat its axis is along x.
    const geo = new THREE.CylinderGeometry(R * 0.8, R, 0.06, 7, 1);
    geo.rotateZ(Math.PI / 2);
    this.brass = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x000000 }), N);
    // A link: a little bent steel clip.
    const lg = new THREE.BoxGeometry(0.03, 0.006, 0.016);
    this.links = new THREE.InstancedMesh(lg, new THREE.MeshLambertMaterial({ color: 0x3c3a36 }), NL);
    const hide = _m.makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) { this.brass.setMatrixAt(i, hide); this.brass.setColorAt(i, _c.set(0xc9a23e)); }
    for (let i = 0; i < NL; i++) this.links.setMatrixAt(i, hide);
    for (const m of [this.brass, this.links]) { m.frustumCulled = false; m.castShadow = false; game.scene.add(m); }
    this.clear();
  }

  /** A new battle (Game.systems). */
  reset() { this.clear(); }

  clear() {
    const hide = _m.makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) this.brass.setMatrixAt(i, hide);
    for (let i = 0; i < NL; i++) this.links.setMatrixAt(i, hide);
    this.brass.instanceMatrix.needsUpdate = this.links.instanceMatrix.needsUpdate = true;
    this.fly = []; this.next = 0; this.nextL = 0; this.heap = new Map(); this.slot = new Array(N).fill(null); this.count = 0;
    this.tinkT = 0;
  }

  /** A round fired: brass out of the ejector at `pos` with velocity `vel`. `near`: the player's gun. */
  eject(pos, vel, near, link) {
    const i = this.next; this.next = (this.next + 1) % N;
    // A slot reused: the casing that was there leaves its heap.
    const old = this.slot[i];
    if (old) { const h = this.heap.get(old); if (h) this.heap.set(old, Math.max(0, h - 1)); }
    this.slot[i] = null;
    // Brass varies: bright new, dull, smoked dark near the neck.
    const k = Math.random();
    this.brass.setColorAt(i, _c.setRGB(0.78 - k * 0.2, 0.62 - k * 0.18, 0.3 - k * 0.1, THREE.SRGBColorSpace));
    this.brass.instanceColor.needsUpdate = true;
    this.fly.push({ i, link: false, near, p: pos.clone(), v: vel.clone(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, 0)),
      w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: 18 + Math.random() * 20, hops: 0, t: 0 });
    if (link) {
      const j = this.nextL; this.nextL = (this.nextL + 1) % NL;
      // Links drop from the feed side, more down than out.
      _p.set(-vel.x * 0.35, -0.2, -vel.z * 0.35);
      this.fly.push({ i: j, link: true, near, p: pos.clone(), v: _p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4)), q: new THREE.Quaternion(),
        w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: 8 + Math.random() * 8, hops: 0, t: 0 });
    }
    if (this.fly.length > 160) this.settle(this.fly.shift());
  }

  key(x, z) { return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; }
  pileAt(x, z) { return (this.heap.get(this.key(x, z)) || 0) * STEP; }

  /** Brass coming to rest: on the heap, or slid down off it to a lower spot alongside. */
  settle(c) {
    let x = c.p.x, z = c.p.z;
    if (!c.link) {
      // A tall heap sheds brass down its sides.
      for (let n = 0; n < 4; n++) {
        const h = this.pileAt(x, z);
        if (h < MAX_H * (0.4 + Math.random() * 0.6)) break;
        let bx = x, bz = z, bh = h;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const nx = x + dx * CELL, nz = z + dz * CELL, nh = this.pileAt(nx, nz);
          if (nh < bh - STEP) { bh = nh; bx = nx; bz = nz; }
        }
        if (bx === x && bz === z) break;
        x = bx + (Math.random() - 0.5) * CELL * 0.6; z = bz + (Math.random() - 0.5) * CELL * 0.6;
      }
    }
    const ground = heightAt(x, z);
    // Into water they just sink.
    const sunk = waterLevel(x, z) > ground + 0.02;
    const y = ground + (c.link ? 0.003 : this.pileAt(x, z) + R * 0.9) - (sunk ? 0.5 : 0);
    // Lying on their side at any angle, tipped a little where they lie across others.
    _q.setFromAxisAngle(Y, Math.random() * Math.PI * 2);
    _q2.setFromAxisAngle(_ax.set(1, 0, 0), (Math.random() - 0.5) * (c.link ? 0.3 : 0.5));
    _q.multiply(_q2);
    _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
    if (c.link) this.links.setMatrixAt(c.i, _m);
    else {
      this.brass.setMatrixAt(c.i, _m);
      const k = this.key(x, z);
      this.heap.set(k, (this.heap.get(k) || 0) + 1);
      this.slot[c.i] = k;
      this.count++;
    }
    this.dirty = true;
  }

  update(dt) {
    const g = this.game;
    this.tinkT -= dt;
    if (!this.fly.length) { this.flush(); return; }
    const keep = [];
    for (const c of this.fly) {
      c.t += dt;
      c.v.y -= 9.8 * dt;
      c.p.addScaledVector(c.v, dt);
      c.q.premultiply(_q.setFromAxisAngle(c.w, c.spin * dt));
      const floor = heightAt(c.p.x, c.p.z) + (c.link ? 0.003 : this.pileAt(c.p.x, c.p.z) + R);
      if (c.p.y <= floor) {
        c.p.y = floor;
        // Brass bounces and rings; a link just drops.
        if (!c.link && c.hops < 2 && c.v.y < -1.2) {
          c.hops++;
          c.v.y = -c.v.y * 0.32; c.v.x *= 0.45; c.v.z *= 0.45; c.spin *= 0.6;
          if (c.near && this.tinkT <= 0 && g.audio.casing) { g.audio.casing(c.hops); this.tinkT = 0.035; }
          // Fresh brass is hot: a thread of smoke now and then.
          if (c.near && Math.random() < 0.08) g.particles.smoke.spawn(c.p, { x: 0, y: 0.25, z: 0 }, 0.025, 0xbdb8ad, 0.9);
        } else { this.settle(c); continue; }
      }
      if (c.t > 4) { this.settle(c); continue; }
      _m.compose(c.p, c.q, _s.set(1, 1, 1));
      (c.link ? this.links : this.brass).setMatrixAt(c.i, _m);
      this.dirty = true;
      keep.push(c);
    }
    this.fly = keep;
    this.flush();
  }

  flush() {
    if (!this.dirty) return;
    this.brass.instanceMatrix.needsUpdate = true;
    this.links.instanceMatrix.needsUpdate = true;
    this.dirty = false;
  }
}
