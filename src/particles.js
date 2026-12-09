import * as THREE from 'three';
import { heightAt } from './terrain.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _sc = new THREE.Vector3();

/** Instanced particle pool: one draw call per pool. */
class Pool {
  constructor(scene, geo, mat, max, { gravity = -9.8, drag = 0.5, grow = 0, bounce = 0, wind = null, windFactor = 0 } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.max = max; this.gravity = gravity; this.drag = drag; this.grow = grow; this.bounce = bounce;
    this.wind = wind; this.windFactor = windFactor;
    this.p = [];
    this.mesh.setColorAt(0, _c.set(0xffffff)); // allocate the colour buffer
  }
  spawn(pos, vel, size, color, life, spin = 5) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push({
      x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, size, color, life, t: 0,
      rx: Math.random() * 6, ry: Math.random() * 6, sx: (Math.random() - 0.5) * spin, sy: (Math.random() - 0.5) * spin,
    });
  }
  update(dt) {
    const arr = this.p;
    const wx = this.wind ? this.wind.x * this.windFactor : 0, wz = this.wind ? this.wind.z * this.windFactor : 0;
    let n = 0;
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      q.t += dt;
      if (q.t >= q.life) continue;
      q.vy += this.gravity * dt;
      const d = Math.max(0, 1 - this.drag * dt);
      q.vx *= d; q.vy *= d; q.vz *= d;
      q.x += (q.vx + wx) * dt; q.y += q.vy * dt; q.z += (q.vz + wz) * dt;
      if (this.bounce >= 0 && this.gravity < 0) {
        const g = heightAt(q.x, q.z);
        if (q.y < g) { q.y = g; q.vy = -q.vy * this.bounce; q.vx *= 0.5; q.vz *= 0.5; q.sx *= 0.5; q.sy *= 0.5; }
      }
      q.rx += q.sx * dt; q.ry += q.sy * dt;
      const k = q.t / q.life;
      let sc = q.size * (1 + this.grow * k);
      if (this.grow) sc *= k < 0.1 ? k / 0.1 : 1 - Math.max(0, (k - 0.6) / 0.4);
      else if (k > 0.85) sc *= (1 - k) / 0.15;
      _q.setFromEuler(_e.set(q.rx, q.ry, 0));
      _m.compose(_s.set(q.x, q.y, q.z), _q, _sc.set(sc, sc, sc));
      this.mesh.setMatrixAt(n, _m);
      this.mesh.setColorAt(n, _c.set(q.color));
      arr[n++] = q;
    }
    arr.length = n;
    this.mesh.count = n;
    // Upload only the live part of the buffers, and nothing while the pool is empty.
    if (n) { upload(this.mesh.instanceMatrix, n * 16); if (this.mesh.instanceColor) upload(this.mesh.instanceColor, n * 3); }
  }
}

const rnd = (a) => (Math.random() - 0.5) * a;
/** Mark the first `count` values of a dynamic attribute for upload. */
function upload(attr, count) { attr.clearUpdateRanges(); attr.addUpdateRange(0, count); attr.needsUpdate = true; }

/** Shell fragments: white-hot streaks flying out of a blast (additive lines, fade to black). */
class Shrapnel {
  constructor(scene, max = 320) {
    this.max = max; this.p = [];
    this.pos = new Float32Array(max * 6); this.col = new Float32Array(max * 6);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  spawn(pos, vel, life) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push({ x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, life, t: 0 });
  }
  update(dt) {
    let n = 0;
    const P = this.pos, C = this.col;
    for (const q of this.p) {
      q.t += dt;
      if (q.t >= q.life) continue;
      q.vy -= 9.8 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const g = heightAt(q.x, q.z);
      if (q.y < g) { q.y = g; q.vy = Math.abs(q.vy) * 0.3; q.vx *= 0.4; q.vz *= 0.4; }
      const k = 1 - q.t / q.life, j = n * 6;
      P[j] = q.x; P[j + 1] = q.y; P[j + 2] = q.z;
      P[j + 3] = q.x - q.vx * 0.035; P[j + 4] = q.y - q.vy * 0.035; P[j + 5] = q.z - q.vz * 0.035;
      C[j] = k; C[j + 1] = k * 0.8; C[j + 2] = k * 0.45;
      C[j + 3] = k * 0.5; C[j + 4] = k * 0.25; C[j + 5] = 0;
      this.p[n++] = q;
    }
    this.p.length = n;
    this.geo.setDrawRange(0, n * 2);
    if (n) { upload(this.geo.attributes.position, n * 6); upload(this.geo.attributes.color, n * 6); }
  }
}

/** Blast shockwave: a ring racing along the ground and a brief bubble of compressed air. */
class Shockwaves {
  constructor(scene) {
    const ringGeo = new THREE.RingGeometry(0.82, 1, 28, 1); ringGeo.rotateX(-Math.PI / 2);
    const bubbleGeo = new THREE.IcosahedronGeometry(1, 2);
    this.list = [];
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xd8cfbf, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      const bubble = new THREE.Mesh(bubbleGeo, new THREE.MeshBasicMaterial({ color: 0xfff2dc, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.visible = bubble.visible = false;
      scene.add(ring, bubble);
      this.list.push({ ring, bubble, t: 1, r: 1 });
    }
  }
  spawn(pos, radius) {
    const w = this.list.reduce((a, b) => (a.t > b.t ? a : b));
    w.t = 0; w.r = radius;
    w.ring.position.set(pos.x, pos.y + 0.25, pos.z); w.bubble.position.copy(pos);
    w.ring.visible = w.bubble.visible = true;
  }
  update(dt) {
    for (const w of this.list) {
      if (w.t >= 1) continue;
      w.t = Math.min(1, w.t + dt / 0.45);
      const e = 1 - Math.pow(1 - w.t, 3);
      w.ring.scale.setScalar(0.5 + w.r * 3.4 * e);
      w.ring.material.opacity = 0.5 * (1 - w.t);
      const b = Math.min(1, w.t * 2.5);
      w.bubble.scale.setScalar(0.5 + w.r * 1.5 * b);
      w.bubble.material.opacity = 0.35 * (1 - b);
      if (w.t >= 1) w.ring.visible = w.bubble.visible = false;
    }
  }
}

export class Particles {
  constructor(scene, wind) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const ico = new THREE.IcosahedronGeometry(1, 0);
    const additive = (o) => new THREE.MeshBasicMaterial({ transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
    this.debris = new Pool(scene, box, new THREE.MeshLambertMaterial({ flatShading: true }), 700, { gravity: -9.8, drag: 0.3, bounce: 0.25 });
    this.smoke = new Pool(scene, ico, new THREE.MeshLambertMaterial({ flatShading: true, transparent: true, opacity: 0.5, depthWrite: false }), 800,
      { gravity: 0.5, drag: 1.2, grow: 2.5, bounce: -1, wind, windFactor: 1 });
    // Long-lived, faint smoke for screens and lingering battle haze.
    this.haze = new Pool(scene, ico, new THREE.MeshLambertMaterial({ flatShading: true, transparent: true, opacity: 0.22, depthWrite: false }), 320,
      { gravity: 0.05, drag: 0.6, grow: 1.6, bounce: -1, wind, windFactor: 0.8 });
    // The plume off a barrel worked hard: lit, rising slowly and carried off downwind.
    this.barrelPool = new Pool(scene, ico, new THREE.MeshLambertMaterial({ flatShading: true, transparent: true, opacity: 0.3, depthWrite: false }), 520,
      { gravity: 0.16, drag: 0.75, grow: 3.4, bounce: -1, wind, windFactor: 0.85 });
    // Thin, unlit curls from a barrel that has just stopped firing; they hang about the gun.
    this.wisps = new Pool(scene, ico, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false }), 220,
      { gravity: 0.35, drag: 1.6, grow: 1.8, bounce: -1, wind, windFactor: 0.3 });
    this.fire = new Pool(scene, ico, additive(0.9), 260, { gravity: 1.5, drag: 2.5, grow: 1.2, bounce: -1, wind, windFactor: 0.3 });
    // Flamethrower jets: fast, long, slightly falling streams.
    this.flame = new Pool(scene, ico, additive(0.75), 420, { gravity: -2.5, drag: 0.35, grow: 1.7, bounce: -1, wind, windFactor: 0.15 });
    // Leaves cut from a tree: flat, fluttering slowly down on the wind, then lying where they land.
    this.leaves = new Pool(scene, new THREE.BoxGeometry(1, 0.12, 0.7), new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide }), 500,
      { gravity: -1.4, drag: 2.6, bounce: 0, wind, windFactor: 0.7 });
    // Sparks off stone and steel: bright, fast and falling.
    this.sparks = new Pool(scene, ico, additive(1), 300, { gravity: -9.8, drag: 1.2, bounce: 0.3 });
    this.shrapnel = new Shrapnel(scene);
    this.shock = new Shockwaves(scene);
    this.dirtC = [0x3d3222, 0x55462f]; // colour of thrown earth on this map
  }
  dirt(pos, normalUp = 1) {
    for (let i = 0; i < 5; i++) {
      this.debris.spawn(pos, { x: rnd(3), y: 2 + Math.random() * 3 * normalUp, z: rnd(3) },
        0.05 + Math.random() * 0.06, Math.random() < 0.5 ? this.dirtC[0] : this.dirtC[1], 0.9 + Math.random() * 0.4);
    }
    this.smoke.spawn(pos, { x: 0, y: 0.6, z: 0 }, 0.2, 0x8a7a60, 1.2);
  }
  /** Water thrown up by a round, a footstep or (k ~ 4) a shell landing in a stream. */
  splash(pos, k = 1) {
    const n = Math.round(4 + k * 6);
    for (let i = 0; i < n; i++) {
      const s = 0.5 + Math.random() * 1.2 * k;
      this.debris.spawn(pos, { x: rnd(s), y: 1.5 + Math.random() * 2.5 * Math.sqrt(k) * (k > 2 ? 2.2 : 1), z: rnd(s) },
        0.03 + Math.random() * 0.035 * Math.min(3, k), Math.random() < 0.5 ? 0xd6e0e2 : 0xaebcbf, 0.5 + Math.random() * 0.4 * k);
    }
    this.smoke.spawn(pos, { x: 0, y: 0.8 * k, z: 0 }, 0.12 * k, 0xcfd8da, 0.5 + k * 0.3);
    if (k > 2) this.shock.spawn(pos, 0.6 * k);
  }
  /** Clods of wet mud flicked up by boots or spinning wheels. */
  mud(pos, vel, n = 2) {
    for (let i = 0; i < n; i++) {
      this.debris.spawn(pos, { x: vel.x + rnd(1.2), y: vel.y + Math.random() * 1.5, z: vel.z + rnd(1.2) },
        0.03 + Math.random() * 0.05, Math.random() < 0.5 ? 0x2f2619 : 0x3d3121, 0.7 + Math.random() * 0.5);
    }
  }
  blood(pos, dir) {
    if (this.noGore) return;
    for (let i = 0; i < 7; i++) {
      this.debris.spawn(pos, { x: dir.x * 3 + rnd(2.5), y: 0.5 + Math.random() * 2.5, z: dir.z * 3 + rnd(2.5) },
        0.04 + Math.random() * 0.05, Math.random() < 0.5 ? 0x7a0d0d : 0x5a0808, 0.7 + Math.random() * 0.5);
    }
    this.smoke.spawn(pos, { x: dir.x, y: 0.3, z: dir.z }, 0.12, 0x6e1212, 0.4);
    if (this.onBlood) this.onBlood(pos, dir);
  }
  spark(pos) {
    for (let i = 0; i < 4; i++) this.fire.spawn(pos, { x: rnd(4), y: Math.random() * 3, z: rnd(4) }, 0.04, 0xffd27a, 0.25);
  }
  casing(pos, vel) { this.debris.spawn(pos, vel, 0.025, 0xc9a23e, 1.6, 25); }
  muzzleSmoke(pos, dir) {
    this.smoke.spawn(pos, { x: dir.x * 2.5 + rnd(0.4), y: dir.y * 2.5 + 0.3, z: dir.z * 2.5 + rnd(0.4) },
      0.035 + Math.random() * 0.03, Math.random() < 0.5 ? 0xbdb8ad : 0x9d988e, 1.0 + Math.random() * 0.5);
  }
  /** A thin curl of smoke from a barrel that has just stopped firing. */
  wisp(pos, k, muzzle) {
    this.wisps.spawn(pos, { x: rnd(0.06), y: 0.18 + k * 0.2 + Math.random() * 0.08, z: rnd(0.06) },
      (muzzle ? 0.014 : 0.011) + k * 0.012, Math.random() < 0.5 ? 0xdedbd4 : 0xc9c5bd, 1.0 + Math.random() * 0.8, 2);
  }
  /** Smoke rolling off a hot barrel after a long burst; `sx`, `sz` set the curl of the column.
   *  In rain it is steam: whiter and fuller. */
  barrelSmoke(pos, k, sx, sz, wet) {
    const steam = wet > 0.2;
    this.barrelPool.spawn(pos, { x: sx + rnd(0.05), y: 0.22 + k * 0.28 + Math.random() * 0.1, z: sz + rnd(0.05) },
      (0.016 + k * 0.018) * (steam ? 1.35 : 1), steam ? (Math.random() < 0.5 ? 0xf1f1ee : 0xe2e3e0) : (Math.random() < 0.5 ? 0xcfcbc3 : 0xb3aea5),
      (2.2 + k * 2.2 + Math.random()) * (steam ? 0.8 : 1), 1.5);
  }
  heatSmoke(pos, heat) {
    const c = heat > 0.85 ? 0x6b6661 : 0xc8c4bb;
    this.smoke.spawn(pos, { x: rnd(0.15), y: 0.35 + heat * 0.5, z: rnd(0.15) }, 0.02 + heat * 0.03, c, 1.2 + Math.random() * 0.8);
  }
  /** One flame-jet particle from a nozzle heading for `target`. */
  flameJet(from, target, speed = 17) {
    const dx = target.x - from.x, dy = target.y - from.y, dz = target.z - from.z;
    const d = Math.hypot(dx, dy, dz);
    const T = d / speed * (0.75 + Math.random() * 0.4);
    const vx = dx / T + rnd(1.5), vz = dz / T + rnd(1.5);
    const vy = dy / T + 0.5 * 2.5 * T + rnd(1);
    const c = Math.random() < 0.3 ? 0xffe08a : Math.random() < 0.6 ? 0xff8a2a : 0xe0501a;
    this.flame.spawn(from, { x: vx, y: vy, z: vz }, 0.06 + Math.random() * 0.05, c, T + 0.1);
    if (Math.random() < 0.25) this.smoke.spawn({ x: from.x + vx * T * 0.6, y: from.y + vy * T * 0.6 + 0.5, z: from.z + vz * T * 0.6 },
      { x: vx * 0.1, y: 1.2, z: vz * 0.1 }, 0.16, Math.random() < 0.5 ? 0x4a4540 : 0x5d5750, 1.4);
  }
  /** Ground fire: flickering flames plus a column of dark smoke. */
  burn(pos, scale = 1, smokeColor = 0x2b2826) {
    this.fire.spawn({ x: pos.x + rnd(0.6 * scale), y: pos.y + 0.1, z: pos.z + rnd(0.6 * scale) },
      { x: rnd(0.5), y: 1 + Math.random() * 1.5, z: rnd(0.5) }, (0.12 + Math.random() * 0.15) * scale,
      Math.random() < 0.5 ? 0xff9a30 : 0xff5a1a, 0.4 + Math.random() * 0.3);
  }
  plume(pos, scale = 1, color = 0x2b2826) {
    this.smoke.spawn({ x: pos.x + rnd(0.5 * scale), y: pos.y + 0.5, z: pos.z + rnd(0.5 * scale) },
      { x: rnd(0.4), y: 1.8 + Math.random() * 1.2, z: rnd(0.4) }, (0.3 + Math.random() * 0.25) * scale,
      Math.random() < 0.5 ? color : 0x45413c, 4 + Math.random() * 3);
  }
  screen(pos, scale = 1) {
    this.haze.spawn({ x: pos.x + rnd(2), y: pos.y + 0.3 + Math.random(), z: pos.z + rnd(2) },
      { x: rnd(2.5), y: 0.4 + Math.random() * 0.5, z: rnd(2.5) }, (1.3 + Math.random() * 1.2) * scale,
      Math.random() < 0.5 ? 0xd9d6cf : 0xbab6ad, 12 + Math.random() * 8);
  }
  explosion(pos, scale = 1) {
    for (let i = 0; i < 14 * scale; i++) {
      const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 8;
      this.fire.spawn(pos, { x: Math.cos(a) * s, y: 2 + Math.random() * 7, z: Math.sin(a) * s }, 0.35 + Math.random() * 0.4,
        Math.random() < 0.5 ? 0xffb347 : 0xff7a1a, 0.35 + Math.random() * 0.25);
    }
    for (let i = 0; i < 40 * scale; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 9;
      this.debris.spawn({ x: pos.x, y: pos.y + 0.2, z: pos.z }, { x: Math.cos(a) * s, y: 4 + Math.random() * 10, z: Math.sin(a) * s },
        0.06 + Math.random() * 0.14, Math.random() < 0.6 ? this.dirtC[0] : this.dirtC[1], 1.5 + Math.random());
    }
    // Fragments and the shockwave.
    for (let i = 0; i < 26 * scale; i++) {
      const a = Math.random() * Math.PI * 2, s = 35 + Math.random() * 55, up = 0.05 + Math.random() * 0.5;
      this.shrapnel.spawn({ x: pos.x, y: pos.y + 0.4, z: pos.z }, { x: Math.cos(a) * s, y: up * s, z: Math.sin(a) * s }, 0.18 + Math.random() * 0.3);
    }
    this.shock.spawn(pos, 2.4 * scale);
    // Ring of dust thrown out along the ground, and clods of earth lobbed high.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3, s = 9 + Math.random() * 7;
      this.smoke.spawn({ x: pos.x, y: pos.y + 0.3, z: pos.z }, { x: Math.cos(a) * s, y: 0.4 + Math.random(), z: Math.sin(a) * s },
        0.5 + Math.random() * 0.4, Math.random() < 0.5 ? 0x8a7f6c : 0x9a8f7a, 1.6 + Math.random());
    }
    for (let i = 0; i < 18 * scale; i++) {
      const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 7;
      this.debris.spawn({ x: pos.x + rnd(1), y: pos.y + 0.3, z: pos.z + rnd(1) }, { x: Math.cos(a) * s, y: 9 + Math.random() * 9, z: Math.sin(a) * s },
        0.14 + Math.random() * 0.18, Math.random() < 0.6 ? this.dirtC[0] : this.dirtC[1], 2.5 + Math.random(), 8);
    }
    for (let i = 0; i < 14 * scale; i++) {
      this.smoke.spawn({ x: pos.x + rnd(2), y: pos.y + Math.random() * 2, z: pos.z + rnd(2) },
        { x: rnd(3), y: 1 + Math.random() * 3, z: rnd(3) }, 0.9 + Math.random() * 0.8,
        Math.random() < 0.5 ? 0x3a3733 : 0x55504a, 3.5 + Math.random() * 3);
    }
    // Dust that hangs over the field long after the blast.
    for (let i = 0; i < 4 * scale; i++) {
      this.haze.spawn({ x: pos.x + rnd(4), y: pos.y + 1 + Math.random() * 2, z: pos.z + rnd(4) },
        { x: rnd(1.5), y: 0.3, z: rnd(1.5) }, 1.5 + Math.random(), Math.random() < 0.5 ? 0x8a7f6c : 0x6f685d, 9 + Math.random() * 6);
    }
  }
  update(dt) {
    this.shrapnel.update(dt); this.shock.update(dt);
    this.debris.update(dt); this.smoke.update(dt); this.haze.update(dt); this.wisps.update(dt); this.barrelPool.update(dt); this.fire.update(dt); this.flame.update(dt); this.leaves.update(dt); this.sparks.update(dt);
  }
}
