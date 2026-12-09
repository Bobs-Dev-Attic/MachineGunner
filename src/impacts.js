// What rounds do to the things they hit besides men and vehicles.
//
// Trees: rounds going through a crown shred it: leaves and twigs come fluttering down, and as
// the hits add up branches break off and fall, leaving the crown visibly thinner and more
// ragged; a burst into the trunk knocks bark off and can bring a branch down too.
// Stone, brick and steel: a round striking them throws sparks and chips (stone dust, plaster,
// splinters off wood), and many glance off: a ricochet whines away and a streak of light
// skips off the surface at an angle.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();

// What a surface throws up and how often rounds glance off it.
const SURF = {
  stone:   { chips: [0x8a8780, 0x6e6b64, 0xa29e94], dust: 0xa49d8c, sparks: 1, rico: 0.45 },
  masonry: { chips: [0xc9bfa4, 0xa89a7c, 0x8c7b62], dust: 0xd2c8b0, sparks: 0.6, rico: 0.3 },
  metal:   { chips: [0x3c3b38, 0x55534e], dust: 0x6a665e, sparks: 2.2, rico: 0.6 },
  wood:    { chips: [0x8a6a40, 0x6b5030, 0xa4865a], dust: 0x8a7a60, sparks: 0, rico: 0.05 },
};

export class Impacts {
  constructor(game) {
    this.game = game;
    this.branches = [];
    this.stickGeo = new THREE.CylinderGeometry(0.03, 0.06, 1, 5); this.stickGeo.translate(0, 0.5, 0);
    this.tuftGeo = new THREE.IcosahedronGeometry(0.45, 0);
    this.mats = new Map();
  }

  reset() {
    for (const b of this.branches) this.game.scene.remove(b.g);
    this.branches = [];
  }

  mat(color) {
    if (!this.mats.has(color)) this.mats.set(color, new THREE.MeshLambertMaterial({ color, flatShading: true }));
    return this.mats.get(color);
  }

  /** A round fired from `origin` along `dir` that flew `dist` m: any tree crown it went
   *  through is shredded. Rounds go through leaves; only trunks stop them. */
  crowns(origin, dir, dist, mine) {
    const g = this.game, trees = g.env.trees;
    if (!trees) return;
    for (const t of trees) {
      if (!t.alive || !t.crown || t.fall) continue;
      const cy = t.pos.y + t.h * (t.sp === 'palm' ? 0.92 : 0.7);
      const r = t.h * (t.sp === 'palm' ? 0.24 : t.sp === 'poplar' || t.sp === 'cypress' || t.sp === 'fir' ? 0.2 : 0.3) * (t.crownK ?? 1);
      _v.set(t.pos.x - origin.x, cy - origin.y, t.pos.z - origin.z);
      const along = _v.dot(dir);
      if (along < 0 || along > dist + r) continue;
      const d2 = _v.lengthSq() - along * along;
      if (d2 > r * r) continue;
      // Through the crown: where the round went in.
      const p = _w.copy(origin).addScaledVector(dir, along);
      this.shred(t, p, dir, mine ? 1 : 0.45);
    }
  }

  /** Leaves and twigs cut away; enough hits and a branch comes off. */
  shred(t, p, dir, k) {
    const g = this.game;
    t.shake = Math.min(1, (t.shake || 0) + 0.12 * k);
    const leaf = t.leaf;
    if (leaf != null) {
      const n = Math.random() < k ? 3 + (Math.random() * 3 | 0) : 1;
      for (let i = 0; i < n; i++) {
        g.particles.leaves.spawn({ x: p.x + (Math.random() - 0.5), y: p.y + (Math.random() - 0.5), z: p.z + (Math.random() - 0.5) },
          { x: dir.x * 1.5 + (Math.random() - 0.5) * 1.5, y: Math.random() * 0.8, z: dir.z * 1.5 + (Math.random() - 0.5) * 1.5 },
          0.07 + Math.random() * 0.06, Math.random() < 0.3 ? shade(leaf, 0.75) : leaf, 4 + Math.random() * 3, 8);
      }
    }
    if (Math.random() < 0.35 * k) g.particles.debris.spawn(p, { x: (Math.random() - 0.5) * 2, y: Math.random(), z: (Math.random() - 0.5) * 2 }, 0.025, 0x6b5030, 1.6);
    t.crownHits = (t.crownHits || 0) + k;
    // Every so many hits a branch breaks away, and the crown is the thinner for it.
    if (t.crownHits >= (t.nextBranch || (t.nextBranch = 5 + Math.random() * 4))) {
      t.crownHits = 0; t.nextBranch = 5 + Math.random() * 5;
      this.dropBranch(t, p, dir);
    }
  }

  /** A branch snaps off and falls, leaves and all; the crown it came out of is left thinner. */
  dropBranch(t, p, dir) {
    const g = this.game;
    t.crownK = Math.max(0.5, (t.crownK ?? 1) * 0.93);
    if (t.crown) {
      // Thinner and more ragged: narrower and lopsided, still on its trunk.
      const s = t.crownK;
      t.crown.scale.set(s * (0.92 + Math.random() * 0.16), 1, s * (0.92 + Math.random() * 0.16));
    }
    const len = 0.8 + Math.random() * Math.min(1.8, t.h * 0.18);
    const G = new THREE.Group();
    const stick = new THREE.Mesh(this.stickGeo, this.mat(0x5a4330)); stick.scale.set(1, len, 1); G.add(stick);
    const twig = new THREE.Mesh(this.stickGeo, this.mat(0x5a4330)); twig.scale.set(0.6, len * 0.5, 0.6); twig.position.y = len * 0.45; twig.rotation.z = 0.7; G.add(twig);
    if (t.leaf != null) {
      for (let i = 0; i < 2; i++) {
        const tuft = new THREE.Mesh(this.tuftGeo, this.mat(i ? shade(t.leaf, 0.85) : t.leaf));
        tuft.position.set((Math.random() - 0.5) * 0.3, len * (0.65 + i * 0.3), (Math.random() - 0.5) * 0.3);
        tuft.scale.setScalar(0.5 + len * 0.25); G.add(tuft);
      }
    }
    G.position.copy(p); G.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    g.scene.add(G);
    this.branches.push({ g: G, v: new THREE.Vector3(dir.x * 1.5 + (Math.random() - 0.5), 0.5, dir.z * 1.5 + (Math.random() - 0.5)),
      spin: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 4), life: 70, down: false });
    g.audio.branchSnap(p.distanceTo(g.playerPos) + 20, g.panOf(p));
    // A last few leaves shaken loose.
    if (t.leaf != null) for (let i = 0; i < 8; i++) g.particles.leaves.spawn(p, { x: (Math.random() - 0.5) * 2, y: Math.random(), z: (Math.random() - 0.5) * 2 }, 0.08, t.leaf, 5, 8);
    while (this.branches.length > 40) g.scene.remove(this.branches.shift().g);
  }

  /** A burst into the trunk: bark flies, and sometimes it brings a branch down. */
  trunk(t, p, dir, mine) {
    if (!t.alive || !t.crown) return;
    if (Math.random() < (mine ? 0.12 : 0.04)) {
      _w.set(t.pos.x, t.pos.y + t.h * (0.55 + Math.random() * 0.25), t.pos.z);
      this.dropBranch(t, _w.clone(), dir);
    }
  }

  /** A round striking stone, brick, steel or wood. */
  surface(hit, dir, mine) {
    const g = this.game, p = hit.point, o = hit.object, ud = o.userData;
    const kind = ud.metal ? 'metal' : ud.surface || (o.isInstancedMesh ? 'stone' : 'masonry');
    const S = SURF[kind] || SURF.stone;
    const dist = p.distanceTo(g.playerPos);
    // The face it struck, to throw chips back off it and skip ricochets along it.
    _n.copy(dir).negate();
    if (hit.face) {
      _n.copy(hit.face.normal);
      if (o.isInstancedMesh && hit.instanceId != null) { const m = new THREE.Matrix4(); o.getMatrixAt(hit.instanceId, m); _n.applyMatrix3(_m3.getNormalMatrix(m)); }
      _n.applyMatrix3(_m3.getNormalMatrix(o.matrixWorld)).normalize();
      if (_n.dot(dir) > 0) _n.negate();
    }
    // Sparks (steel and stone), chips and a puff of dust.
    const ns = Math.round(S.sparks * (2 + Math.random() * 3));
    for (let i = 0; i < ns; i++) g.particles.sparks.spawn(p, { x: _n.x * 4 + (Math.random() - 0.5) * 6, y: _n.y * 4 + Math.random() * 4, z: _n.z * 4 + (Math.random() - 0.5) * 6 }, 0.02 + Math.random() * 0.025, Math.random() < 0.5 ? 0xffe2a0 : 0xffb850, 0.2 + Math.random() * 0.3);
    const nc = 3 + (Math.random() * 3 | 0);
    for (let i = 0; i < nc; i++) g.particles.debris.spawn(p, { x: _n.x * 2.5 + (Math.random() - 0.5) * 2.5, y: _n.y * 2.5 + 1 + Math.random() * 2, z: _n.z * 2.5 + (Math.random() - 0.5) * 2.5 }, 0.02 + Math.random() * 0.035, S.chips[(Math.random() * S.chips.length) | 0], 0.8 + Math.random() * 0.5);
    g.particles.smoke.spawn(p, { x: _n.x * 0.8, y: 0.4, z: _n.z * 0.8 }, kind === 'metal' ? 0.1 : 0.18, S.dust, 0.9);
    // Glancing off: the whine, and now and then a streak skipping away.
    if (Math.random() < S.rico) {
      if (mine || dist < 45) g.audio.ricochet(dist, g.panOf(p));
      if (Math.random() < (mine ? 0.45 : 0.2)) {
        // Mirror the round off the face, then scatter it.
        const d = _w.copy(dir).addScaledVector(_n, -2 * dir.dot(_n));
        d.x += (Math.random() - 0.5) * 0.7; d.y += Math.random() * 0.5; d.z += (Math.random() - 0.5) * 0.7; d.normalize();
        const from = p.clone().addScaledVector(_n, 0.05);
        g.spawnTracer(from, from.clone().addScaledVector(d, 18 + Math.random() * 40));
      }
    } else if (mine || dist < 25) {
      if (kind === 'metal' || kind === 'wood') g.audio.impact(dist, g.panOf(p)); else g.audio.brick(dist, g.panOf(p));
    }
    g.marks.bullet(hit, dir);
  }

  update(dt) {
    for (const b of this.branches) {
      if (!b.down) {
        b.v.y -= 9.8 * dt; b.v.x *= 1 - dt * 0.6; b.v.z *= 1 - dt * 0.6;
        b.g.position.addScaledVector(b.v, dt);
        b.g.rotation.x += b.spin.x * dt; b.g.rotation.y += b.spin.y * dt; b.g.rotation.z += b.spin.z * dt;
        const gy = heightAt(b.g.position.x, b.g.position.z) + 0.08;
        if (b.g.position.y <= gy) {
          // Down: lying across the ground.
          b.down = true; b.g.position.y = gy;
          b.g.rotation.set(Math.PI / 2 - 0.15 + Math.random() * 0.3, b.g.rotation.y, 0);
          this.game.particles.dirt(b.g.position, 0.3);
        }
      } else if ((b.life -= dt) < 5) {
        b.g.position.y -= dt * 0.12;   // trodden in and gone
        if (b.life <= 0) { b.done = true; this.game.scene.remove(b.g); }
      }
    }
    if (this.branches.some((b) => b.done)) this.branches = this.branches.filter((b) => !b.done);
  }
}

function shade(hex, k) {
  const c = new THREE.Color(hex); c.multiplyScalar(k); return c.getHex();
}
