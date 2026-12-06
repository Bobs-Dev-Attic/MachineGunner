import * as THREE from 'three';
import { heightAt } from './terrain.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** Instanced particle pool: one draw call per pool. */
class Pool {
  constructor(scene, geo, mat, max, { gravity = -9.8, drag = 0.5, grow = 0, bounce = 0 } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.max = max; this.gravity = gravity; this.drag = drag; this.grow = grow; this.bounce = bounce;
    this.p = [];
    // prime colour buffer
    this.mesh.setColorAt(0, _c.set(0xffffff));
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
    let n = 0;
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      q.t += dt;
      if (q.t >= q.life) continue;
      q.vy += this.gravity * dt;
      const d = Math.max(0, 1 - this.drag * dt);
      q.vx *= d; q.vy *= d; q.vz *= d;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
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
      _m.compose(_s.set(q.x, q.y, q.z), _q, new THREE.Vector3(sc, sc, sc));
      this.mesh.setMatrixAt(n, _m);
      this.mesh.setColorAt(n, _c.set(q.color));
      arr[n++] = q;
    }
    arr.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class Particles {
  constructor(scene) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const ico = new THREE.IcosahedronGeometry(1, 0);
    this.debris = new Pool(scene, box, new THREE.MeshLambertMaterial({ flatShading: true }), 700, { gravity: -9.8, drag: 0.3, bounce: 0.25 });
    this.smoke = new Pool(scene, ico, new THREE.MeshLambertMaterial({ flatShading: true, transparent: true, opacity: 0.55, depthWrite: false }), 260, { gravity: 0.6, drag: 1.2, grow: 2.5, bounce: -1 });
    this.fire = new Pool(scene, ico, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }), 120, { gravity: 1.5, drag: 2.5, grow: 1.2, bounce: -1 });
  }
  dirt(pos, normalUp = 1) {
    for (let i = 0; i < 5; i++) {
      this.debris.spawn(pos, { x: (Math.random() - 0.5) * 3, y: 2 + Math.random() * 3 * normalUp, z: (Math.random() - 0.5) * 3 },
        0.05 + Math.random() * 0.06, Math.random() < 0.5 ? 0x4a3d2a : 0x5f4e33, 0.9 + Math.random() * 0.4);
    }
    this.smoke.spawn(pos, { x: 0, y: 0.6, z: 0 }, 0.18, 0x8a7a60, 0.9);
  }
  blood(pos, dir) {
    for (let i = 0; i < 7; i++) {
      this.debris.spawn(pos, { x: dir.x * 3 + (Math.random() - 0.5) * 2.5, y: 0.5 + Math.random() * 2.5, z: dir.z * 3 + (Math.random() - 0.5) * 2.5 },
        0.04 + Math.random() * 0.05, Math.random() < 0.5 ? 0x7a0d0d : 0x5a0808, 0.7 + Math.random() * 0.5);
    }
    this.smoke.spawn(pos, { x: dir.x, y: 0.3, z: dir.z }, 0.12, 0x6e1212, 0.4);
  }
  spark(pos) {
    for (let i = 0; i < 4; i++) {
      this.fire.spawn(pos, { x: (Math.random() - 0.5) * 4, y: Math.random() * 3, z: (Math.random() - 0.5) * 4 }, 0.04, 0xffd27a, 0.25);
    }
  }
  casing(pos, vel) {
    this.debris.spawn(pos, vel, 0.025, 0xc9a23e, 1.6, 25);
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
        0.06 + Math.random() * 0.14, Math.random() < 0.6 ? 0x3d3222 : 0x55462f, 1.5 + Math.random());
    }
    for (let i = 0; i < 12 * scale; i++) {
      this.smoke.spawn({ x: pos.x + (Math.random() - 0.5) * 2, y: pos.y + Math.random() * 2, z: pos.z + (Math.random() - 0.5) * 2 },
        { x: (Math.random() - 0.5) * 3, y: 1 + Math.random() * 3, z: (Math.random() - 0.5) * 3 }, 0.9 + Math.random() * 0.8,
        Math.random() < 0.5 ? 0x3a3733 : 0x55504a, 3 + Math.random() * 2.5);
    }
  }
  update(dt) {
    this.debris.update(dt); this.smoke.update(dt); this.fire.update(dt);
  }
}
