// The leavings of the fighting: brass shell cases in heaps behind our guns and strewn where
// guns stood in earlier battles, ammunition boxes, helmets, jerrycans and tins, tyres from
// wrecked trucks (some of them still burning, see Game.reset), and paper and rags blowing across
// the field in the wind: newspaper, letters, ration cartons, field dressings. Built per map.
import * as THREE from 'three';
import { MAP, heightAt, mulberry32, inStream, waterLevel, STATION_SITES } from './terrain.js';
import { WIRE_LINES } from './environment.js';

const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });
const _o = new THREE.Object3D(), _c = new THREE.Color();

// Bits of paper and cloth: colour, size (m), how easily the wind takes them (1 = newspaper).
const SCRAPS = [
  { col: 0xe4dfcf, w: 0.58, h: 0.42, lift: 1 },     // newspaper, a whole sheet
  { col: 0xd8d2c0, w: 0.36, h: 0.26, lift: 1.1 },   // letters, leaflets
  { col: 0xf0ece0, w: 0.2, h: 0.14, lift: 1.25 },   // scraps
  { col: 0xa08766, w: 0.4, h: 0.3, lift: 0.55 },    // ration carton
  { col: 0x8b8a62, w: 0.3, h: 0.3, lift: 0.6 },     // khaki rag
  { col: 0xd9d3c8, w: 0.5, h: 0.12, lift: 0.85 },   // field dressing, bandage
];

export class Litter {
  constructor(game) {
    this.game = game;
    this.root = null; this.scraps = []; this.tyreFires = [];
  }

  /** Where it's dry, clear of the nests and the wire, and on the map. */
  ok(x, z, clear = 4) {
    if (inStream(x, z, 0.6)) return false;
    if (STATION_SITES.some((s) => Math.hypot(x - s.x, z - s.z) < clear + 3)) return false;
    if (WIRE_LINES.some((w) => Math.abs(z - w) < 1.2)) return false;
    return Number.isFinite(heightAt(x, z));
  }

  build() {
    const g = this.game;
    if (this.root) { g.scene.remove(this.root); this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
    this.root = new THREE.Group(); this.root.name = 'litter';
    g.scene.add(this.root);
    this.scraps = []; this.tyreFires = [];
    if (MAP.ship) return; // a battleship's deck is kept clear
    const rng = mulberry32((MAP.seed || 1) + 4040);
    const desert = MAP.id === 'desert', snow = MAP.id === 'forest';

    // ---- brass: field-gun cases (big) and the small change of a long fight.
    const brass = lam(0xb08a3a), dull = lam(0x7d6a3e);
    const caseGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.42, 7);
    const shellMesh = new THREE.InstancedMesh(caseGeo, brass, 220);
    let ns = 0;
    const lay = (x, z, upright = false, s = 1) => {
      if (ns >= 220) return;
      const y = heightAt(x, z);
      _o.position.set(x, y + (upright ? 0.21 * s : 0.05 * s), z);
      _o.rotation.set(upright ? (rng() - 0.5) * 0.1 : Math.PI / 2, rng() * 6.28, 0, 'YXZ');
      _o.scale.setScalar(s); _o.updateMatrix(); shellMesh.setMatrixAt(ns, _o.matrix);
      shellMesh.setColorAt(ns, _c.set(rng() < 0.3 ? 0x8f7034 : rng() < 0.5 ? 0xc29a48 : 0xb08a3a));
      ns++;
    };
    // Behind each of our field guns: a heap of fired cases, and a few stood up in a row.
    for (const G of g.ourLine.guns || []) {
      const back = G.gun.rotation.y + Math.PI, c = G.c;
      for (let i = 0; i < 26; i++) {
        const a = back + (rng() - 0.5) * 1.6, r = 1.5 + rng() * 3;
        lay(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, false, 1.4);
      }
      for (let i = 0; i < 5; i++) {
        const a = back + 0.9, r = 3.2;
        lay(c.x + Math.sin(a) * r + Math.cos(a) * (i - 2) * 0.16, c.z + Math.cos(a) * r - Math.sin(a) * (i - 2) * 0.16, true, 1.4);
      }
    }
    // Where guns stood in earlier fighting, out in the field and behind our line.
    for (let k = 0; k < 9; k++) {
      const cx = (rng() - 0.5) * 120, cz = k < 3 ? 6 + rng() * 22 : -20 - rng() * 110;
      if (!this.ok(cx, cz, 6)) continue;
      const n = 6 + ((rng() * 10) | 0), small = rng() < 0.5;
      for (let i = 0; i < n; i++) lay(cx + (rng() - 0.5) * 3.5, cz + (rng() - 0.5) * 3.5, rng() < 0.15, small ? 0.75 : 1.2);
    }
    shellMesh.count = ns; this.root.add(shellMesh);

    // ---- kit thrown away or left by the dead: helmets, jerrycans, tins, ammunition boxes.
    const kit = [
      { geo: new THREE.SphereGeometry(0.16, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), col: desert ? 0x8a7a54 : 0x4c5138, y: 0, n: 26 },
      { geo: new THREE.BoxGeometry(0.34, 0.46, 0.16), col: desert ? 0x8a6f3c : 0x4e5434, y: 0.12, n: 14, flop: true },
      { geo: new THREE.CylinderGeometry(0.06, 0.06, 0.11, 7), col: 0x8a8a80, y: 0.04, n: 40, flop: true },
      { geo: new THREE.BoxGeometry(0.5, 0.24, 0.26), col: 0x5b4a30, y: 0.12, n: 22 },
      { geo: new THREE.BoxGeometry(0.42, 0.06, 0.3), col: 0x6b5636, y: 0.03, n: 14 },   // a broken crate lid
    ];
    for (const K of kit) {
      const m = new THREE.InstancedMesh(K.geo, lam(K.col), K.n);
      let n = 0;
      for (let i = 0; i < K.n * 2 && n < K.n; i++) {
        const x = (rng() - 0.5) * 130, z = 12 - rng() * 140;
        if (!this.ok(x, z)) continue;
        const flat = K.flop && rng() < 0.5;
        _o.position.set(x, heightAt(x, z) + (flat ? 0.05 : K.y), z);
        _o.rotation.set(flat ? Math.PI / 2 : (rng() - 0.5) * 0.4, rng() * 6.28, (rng() - 0.5) * 0.3, 'YXZ');
        _o.scale.setScalar(1); _o.updateMatrix(); m.setMatrixAt(n++, _o.matrix);
      }
      m.count = n; this.root.add(m);
    }

    // ---- tyres off burnt-out trucks: some in stacks, some still burning (black smoke).
    const tyreGeo = new THREE.TorusGeometry(0.42, 0.17, 6, 12), rubber = lam(0x1d1c1b);
    const tyres = new THREE.InstancedMesh(tyreGeo, rubber, 60);
    let nt = 0;
    const sites = 7 + ((rng() * 4) | 0);
    let made = 0;
    for (let k = 0; k < sites * 4 && made < sites; k++) {
      const x = (rng() - 0.5) * 120, z = 14 - rng() * 130;
      if (!this.ok(x, z, 7)) continue;
      made++;
      const stack = 1 + ((rng() * 3) | 0), y0 = heightAt(x, z);
      for (let i = 0; i < stack && nt < 60; i++) {
        _o.position.set(x + (rng() - 0.5) * 0.15, y0 + 0.17 + i * 0.32, z + (rng() - 0.5) * 0.15);
        _o.rotation.set(Math.PI / 2 + (rng() - 0.5) * 0.25, 0, (rng() - 0.5) * 0.25);
        _o.scale.setScalar(1); _o.updateMatrix(); tyres.setMatrixAt(nt++, _o.matrix);
      }
      // A loose one rolled off on its side.
      if (rng() < 0.5 && nt < 60) {
        const a = rng() * 6.28, x2 = x + Math.cos(a) * 1.6, z2 = z + Math.sin(a) * 1.6;
        _o.position.set(x2, heightAt(x2, z2) + 0.4, z2); _o.rotation.set(0.2, a, 0); _o.updateMatrix(); tyres.setMatrixAt(nt++, _o.matrix);
      }
      if (rng() < (snow ? 0.4 : 0.6)) this.tyreFires.push(new THREE.Vector3(x, y0 + 0.2 + stack * 0.32, z));
    }
    tyres.count = nt; this.root.add(tyres);

    // ---- paper and rags on the wind.
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = lam(0xffffff, { side: THREE.DoubleSide });
    const N = 90;
    this.scrapMesh = new THREE.InstancedMesh(geo, mat, N);
    this.scrapMesh.frustumCulled = false;
    for (let i = 0; i < N; i++) {
      const S = SCRAPS[(rng() * SCRAPS.length) | 0];
      const s = {
        S, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: rng() * 6, ry: rng() * 6, rz: 0, sx: 0, sy: 0, air: false,
        ph: rng() * 100, rest: 0,
      };
      this.place(s, rng, false);
      this.scrapMesh.setColorAt(i, _c.set(S.col).multiplyScalar(snow ? 1 : 0.92 + rng() * 0.08));
      this.scraps.push(s);
    }
    this.scrapMesh.instanceColor.needsUpdate = true;
    this.root.add(this.scrapMesh);
    this.t = 0;
  }

  /** Put a scrap down somewhere on the field, or, `upwind`, at the edge the wind blows from. */
  place(s, rng = Math.random, upwind = true) {
    const W = this.game.wind;
    for (let k = 0; k < 12; k++) {
      // Most of it on our side of no-man's land, where the fighting has been.
      let x = (rng() - 0.5) * 150, z = rng() < 0.6 ? 10 - rng() * 55 : 20 - rng() * 150;
      if (upwind && (Math.abs(W.x) > 0.05 || Math.abs(W.z) > 0.05)) {
        if (Math.abs(W.x) > Math.abs(W.z)) x = -Math.sign(W.x) * 75; else z = W.z > 0 ? -130 : 20;
      }
      if (inStream(x, z)) continue;
      s.x = x; s.z = z; s.y = this.ground(x, z) + 0.02;
      s.vx = s.vy = s.vz = 0; s.air = false;
      return;
    }
  }

  ground(x, z) { return Math.max(heightAt(x, z), waterLevel(x, z)); }

  update(dt) {
    if (!this.scrapMesh || !this.scraps.length) return;
    const g = this.game, W = g.wind;
    this.t += dt;
    const ws = Math.hypot(W.x, W.z);
    // Wet paper lies flat; dry paper goes with the wind.
    const dry = 1 - Math.min(0.85, (g.weather.wet || 0) * 1.2);
    const P = g.playerPos;
    let i = 0;
    for (const s of this.scraps) {
      // Gusts: each scrap feels its own, coming and going.
      const gust = 0.45 + 0.55 * Math.max(0, Math.sin(this.t * 0.7 + s.ph) + Math.sin(this.t * 1.9 + s.ph * 1.7) * 0.6);
      const push = ws * gust * s.S.lift * dry;
      const gy = this.ground(s.x, s.z);
      if (!s.air) {
        // Lying still until a gust is strong enough to drag it, then skittering along.
        if (push > 0.7) {
          const k = (push - 0.7) * 2.4;
          s.vx += (W.x / (ws || 1) * k * 2.4 - s.vx) * Math.min(1, dt * 3);
          s.vz += (W.z / (ws || 1) * k * 2.4 - s.vz) * Math.min(1, dt * 3);
          s.ry += k * dt * 3; s.rx = Math.PI / 2 + Math.sin(this.t * 6 + s.ph) * 0.3 * Math.min(1, k);
          // Now and then a strong gust picks it up.
          if (push > 1.1 && Math.random() < dt * 0.4) { s.air = true; s.vy = 1.2 + Math.random() * 2.2 * push; s.sx = (Math.random() - 0.5) * 8; s.sy = (Math.random() - 0.5) * 8; }
        } else { s.vx *= 1 - Math.min(1, dt * 4); s.vz *= 1 - Math.min(1, dt * 4); s.rx += (Math.PI / 2 - s.rx) * Math.min(1, dt * 3); }
        s.y = gy + 0.02;
      } else {
        // Fluttering: carried by the wind, falling slowly, tumbling.
        const k = Math.min(1, dt * 1.6);
        s.vx += (W.x * gust * 1.6 * dry - s.vx) * k;
        s.vz += (W.z * gust * 1.6 * dry - s.vz) * k;
        s.vy += (-0.9 - s.vy * 0.8) * dt + Math.sin(this.t * 3 + s.ph) * 0.9 * dt * push;
        s.rx += s.sx * dt; s.ry += s.sy * dt;
        s.y += s.vy * dt;
        if (s.y <= gy + 0.02) { s.y = gy + 0.02; s.air = false; s.vy = 0; }
      }
      s.x += s.vx * dt; s.z += s.vz * dt;
      // Blown off the field: another comes in from upwind.
      if (Math.abs(s.x) > 80 || s.z < -135 || s.z > 25) this.place(s);
      // Don't plaster one on the gunner's face.
      const near = Math.hypot(s.x - P.x, s.z - P.z) < 1.2 && Math.abs(s.y - P.y) < 1;
      _o.position.set(s.x, s.y, s.z);
      _o.rotation.set(s.rx, s.ry, s.rz, 'YXZ');
      _o.scale.set(near ? 0 : s.S.w, near ? 0 : s.S.h, 1);
      _o.updateMatrix();
      this.scrapMesh.setMatrixAt(i++, _o.matrix);
    }
    this.scrapMesh.instanceMatrix.needsUpdate = true;
  }
}
