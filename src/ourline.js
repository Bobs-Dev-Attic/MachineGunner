// Our side of the line, beyond the three guns.
//
// Foxholes and short sandbag parapets dug in between and beside the nests: the riflemen fight
// from them, and they are far harder to hit there. Two of our own mortar pits a little behind
// the line: their crews lob bombs into the attack every so often while it is in the open. And a
// battery of field guns dug in back on a flank: when the gunner calls artillery, it is these
// guns he hears and sees fire.
import * as THREE from 'three';
import { heightAt, waterLevel, STATION_SITES, MAP } from './terrain.js';
import { buildSoldier, animateSoldier, rollLook } from './soldier.js';
import { rollBody } from './personality.js';

const _v = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);

/** Fighting positions along our line, for the riflemen (squad.js). Rebuilt with each map. */
export const FOXHOLES = [];

const lam = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });

export class OurLine {
  constructor(game) {
    this.game = game;
    this.root = null;
    this.mortars = []; this.guns = []; this.queue = [];
    this.bagGeo = new THREE.BoxGeometry(0.6, 0.19, 0.34); this.bagGeo.translate(0, 0.095, 0);
    this.mats = { steel: lam(0x3e4236), dark: lam(0x24261f), wood: lam(0x5a4a34), earth: lam(0x3a3022), net: lam(0x4d5236) };
  }

  /** Where the map lets us dig: dry ground, clear of buildings and the nests. */
  ok(x, z, clear = 4) {
    const g = this.game, y = heightAt(x, z);
    if (waterLevel(x, z) > y - 0.1) return false;
    if (STATION_SITES.some((s) => Math.hypot(s.x - x, s.z - z) < (s.shelter ? Math.max(clear, 8) : clear))) return false;
    if ((g.env.houses || []).some((h) => Math.hypot(h.x - x, h.z - z) < Math.max(h.L, h.W) * 0.8 + 3)) return false;
    if ((g.env.trees || []).some((t) => Math.hypot(t.pos.x - x, t.pos.z - z) < 2.4)) return false; // a copse on the line
    // Not on a steep slope.
    if (Math.abs(heightAt(x + 2, z) - heightAt(x - 2, z)) > 1.6 || Math.abs(heightAt(x, z + 2) - heightAt(x, z - 2)) > 1.6) return false;
    return true;
  }

  /** Search outwards from (x, z) for a place we can dig. */
  find(x, z, clear = 4, R = 14) {
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4, r = (i / 40) * R;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (this.ok(px, pz, clear)) return new THREE.Vector3(px, heightAt(px, pz), pz);
    }
    return null;
  }

  build() {
    const g = this.game;
    if (this.root) { g.scene.remove(this.root); this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
    this.root = new THREE.Group(); this.root.name = 'ourline';
    g.scene.add(this.root);
    this.mortars = []; this.guns = []; FOXHOLES.length = 0;
    if (MAP.noLine) return;
    const sandy = MAP.id === 'forest' ? 0x9a8c6c : MAP.id === 'desert' ? 0xb49c6a : 0x8c7b55;
    const bags = new THREE.InstancedMesh(this.bagGeo, lam(sandy), 400);
    const tmp = new THREE.Object3D();
    let nb = 0;
    const bag = (x, y, z, ry) => {
      if (nb >= 400) return;
      tmp.position.set(x, y, z); tmp.rotation.set(0, ry + (Math.random() - 0.5) * 0.15, 0);
      tmp.scale.set(1, 1 + (Math.random() - 0.5) * 0.2, 1); tmp.updateMatrix(); bags.setMatrixAt(nb++, tmp.matrix);
    };
    // A curved row of bags, `n` long, `layers` high, facing `face` (yaw), centred on c.
    const parapet = (c, face, n, layers, R = 1.4, arc = 1.6) => {
      for (let l = 0; l < layers; l++) {
        for (let i = 0; i < n - (l % 2); i++) {
          const a = face + Math.PI + (i / Math.max(1, n - 1) - 0.5) * arc + (l % 2) * 0.1;
          const x = c.x + Math.sin(a) * R, z = c.z + Math.cos(a) * R;
          bag(x, heightAt(x, z) - 0.03 + l * 0.18, z, a + Math.PI / 2);
        }
      }
    };
    const pit = (c, r) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 9), this.mats.earth);
      m.rotation.x = -Math.PI / 2; m.position.set(c.x, c.y + 0.04, c.z); this.root.add(m);
    };

    // ---- foxholes along the line, a little behind it, between and beyond the nests.
    const xs = [-46, -38, -17, -9, 9, 17, 38, 46];
    for (const x0 of xs) {
      const z0 = lineZ(x0) + 1.6;
      const c = this.find(x0 + rnd(-2, 2), z0 + rnd(-0.5, 0.8), 4.5, 6);
      if (!c) continue;
      pit(c, 0.9);
      parapet(c, 0, 6, 2, 1.25, 1.9);
      FOXHOLES.push(c);
    }
    // Short walls of bags along the line between them.
    for (const x0 of [-31, -4, 4, 31]) {
      const z0 = lineZ(x0) + 0.4;
      const c = this.find(x0, z0, 4, 3);
      if (!c) continue;
      for (let l = 0; l < 2; l++) for (let i = 0; i < 6 - l; i++) {
        const x = c.x - 1.6 + i * 0.62 + l * 0.3;
        bag(x, heightAt(x, c.z) - 0.03 + l * 0.18, c.z, 0);
      }
      FOXHOLES.push(new THREE.Vector3(c.x, c.y, c.z + 0.7));
    }

    // ---- our two mortar pits, either side of the centre a little behind the line.
    for (const x0 of [-15, 15]) {
      const c = this.find(x0, lineZ(x0) + 10, 5, 10);
      if (!c) continue;
      pit(c, 1.6);
      parapet(c, 0, 14, 2, 1.9, Math.PI * 1.7);
      const tube = this.mortarTube(); tube.position.copy(c); tube.rotation.y = Math.PI; this.root.add(tube);
      const crew = [this.man(c, -0.55, 0.55, 'kneel'), this.man(c, 0.6, 0.1, 'crouch')];
      this.mortars.push({ c, tube, muzzle: tube.userData.muzzle, crew, fireT: rnd(6, 14), recoil: 0 });
    }

    // ---- the battery: three field guns dug in on a flank, well back, under nets.
    const side = MAP.batterySide ?? (Math.random() < 0.5 ? -1 : 1);
    const bx = side * 62, bz = 24;
    let gi = 0;
    for (let i = 0; i < 3; i++) {
      const c = this.find(bx + i * 9 * side, bz + i * 3, 5, 16);
      if (!c) continue;
      pit(c, 2.3);
      parapet(c, 0, 16, 2, 2.6, Math.PI * 1.3);
      const gun = this.fieldGun(); gun.position.copy(c);
      // Laid on the enemy's side of the field, angled a little across it.
      gun.rotation.y = Math.PI - side * 0.25;
      this.root.add(gun);
      const crew = [this.man(c, -1.1, 1.6, 'kneel', gun.rotation.y), this.man(c, 1.2, 1.9, 'crouch', gun.rotation.y), this.man(c, 0.4, 3, 'aim', gun.rotation.y)];
      this.guns.push({ c, gun, barrel: gun.userData.barrel, muzzle: gun.userData.muzzle, crew, recoil: 0, i: gi++ });
    }
    bags.count = nb;
    bags.instanceMatrix.needsUpdate = true;
    this.root.add(bags);
  }

  mortarTube() {
    const P = this.game.mortarParts;
    const tube = new THREE.Group();
    tube.add(new THREE.Mesh(P.plate, P.mat));
    const barrel = new THREE.Mesh(P.tube, P.mat); barrel.position.set(0, 0.42, 0.2); barrel.rotation.x = 0.75; tube.add(barrel);
    for (const sx of [-0.18, 0.18]) { const l = new THREE.Mesh(P.leg, P.mat); l.position.set(sx, 0.3, 0.5); l.rotation.set(-0.35, 0, sx); tube.add(l); }
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.85, 0.57); tube.add(muzzle);
    tube.userData.muzzle = muzzle; tube.userData.barrel = barrel;
    return tube;
  }

  /** A light field gun: split trail, wheels, shield and a long barrel. Muzzle to +z. */
  fieldGun() {
    const M = this.mats, g = new THREE.Group();
    const box = (w, h, d, x, y, z, m = M.steel, p = g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); p.add(b); return b; };
    box(1.8, 0.12, 0.3, 0, 0.62, 0.1);                       // axle
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 10), M.dark);
      w.rotation.z = Math.PI / 2; w.position.set(s * 0.95, 0.55, 0.1); g.add(w);
      const t = box(0.14, 0.12, 2.6, s * 0.45, 0.35, -1.2); t.rotation.y = s * 0.22; t.rotation.x = -0.12;   // trails
    }
    box(1.7, 1.1, 0.06, 0, 1.05, 0.35);                      // shield
    const cradle = new THREE.Group(); cradle.position.set(0, 1.0, 0.2); g.add(cradle);
    cradle.rotation.x = -0.32;                                 // elevated
    const barrel = new THREE.Group(); cradle.add(barrel);
    box(0.3, 0.3, 1.2, 0, 0, -0.2, M.steel, barrel);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 8), M.steel);
    tube.rotation.x = Math.PI / 2; tube.position.z = 1.4; barrel.add(tube);
    const muzzle = new THREE.Object3D(); muzzle.position.z = 2.75; barrel.add(muzzle);
    // Camouflage net thrown over poles behind it.
    const net = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.2, 3, 2), M.net);
    const pa = net.geometry.attributes.position;
    for (let i = 0; i < pa.count; i++) pa.setZ(i, (Math.random() - 0.5) * 0.35);
    net.geometry.computeVertexNormals();
    net.rotation.x = -Math.PI / 2 + 0.25; net.position.set(0, 1.9, -1.6); net.material = M.net;
    net.material.side = THREE.DoubleSide; g.add(net);
    g.userData.barrel = barrel; g.userData.muzzle = muzzle;
    return g;
  }

  /** A man of the crew, at (dx, dz) in the frame of a position at c facing `face`. */
  man(c, dx, dz, pose, face = Math.PI) {
    const body = rollBody();
    const rig = buildSoldier({ ally: true, weapon: 'none', scale: body.size, build: body.build, look: rollLook({ ally: true }) });
    const cf = Math.cos(face), sf = Math.sin(face);
    // dz is how far behind the position (away from the way it faces), dx to its side.
    const x = c.x + dx * cf - dz * sf, z = c.z - dx * sf - dz * cf;
    rig.root.position.set(x, heightAt(x, z), z);
    rig.root.rotation.y = face + (Math.random() - 0.5) * 0.6;
    for (let i = 0; i < 12; i++) animateSoldier(rig, pose, Math.random() * 6, 1);
    this.root.add(rig.root);
    return { rig, pose, t: Math.random() * 6 };
  }

  /** The battery fires: called with each shell of a barrage the gunner called down. */
  batteryFire(i) {
    const g = this.game;
    if (!this.guns.length) return;
    const G = this.guns[i % this.guns.length];
    G.recoil = 1;
    G.muzzle.getWorldPosition(_v);
    const d = _v.distanceTo(g.playerPos);
    g.particles.fire.spawn(_v, { x: 0, y: 0.5, z: 0 }, 0.9, 0xffd080, 0.1);
    g.particles.fire.spawn(_v, { x: 0, y: 0.5, z: 0 }, 0.6, 0xffa040, 0.16);
    for (let k = 0; k < 6; k++) g.particles.smoke.spawn(_v, { x: (Math.random() - 0.5) * 3, y: 0.6 + Math.random() * 1.5, z: (Math.random() - 0.5) * 3 }, 0.38, 0xb8b4aa, 3);
    // Dust kicked up from the ground in front by the blast.
    g.particles.dirt({ x: _v.x, y: heightAt(_v.x, _v.z), z: _v.z }, 0.6);
    g.audio.cannon(d, g.panOf(_v));
    g.booms?.flash(_v, 0.8);
  }

  /** A barrage called: the guns fire it round by round. */
  salvo(rounds, gap) {
    // The battery commander gives the order, and the first gun goes off a moment later.
    let lead = 0;
    if (this.guns.length) {
      const g = this.game;
      this.guns[0].gun.getWorldPosition(_v);
      if (g.audio.shoutFire(_v.distanceTo(g.playerPos), g.panOf(_v))) lead = 0.7;
    }
    for (let i = 0; i < rounds; i++) this.queue.push({ t: lead + i * gap * 0.9 + Math.random() * 0.1, i });
    return lead;
  }

  update(dt) {
    const g = this.game;
    if (this.queue.length) {
      for (const q of this.queue) if ((q.t -= dt) <= 0) { this.batteryFire(q.i); q.done = true; }
      this.queue = this.queue.filter((q) => !q.done);
    }
    for (const G of this.guns) {
      if (G.recoil > 0) G.recoil = Math.max(0, G.recoil - dt * 1.6);
      G.barrel.position.z = -Math.sin(Math.min(1, G.recoil) * Math.PI * 0.5) * 0.55;
    }
    // Our mortars work over the attack while it is in the open.
    const live = g.inBreak || g.over ? [] : g.enemies.filter((e) => e.alive && !e.retreat && e.pos.z < -18 && e.pos.z > -120);
    for (const M of this.mortars) {
      if (M.recoil > 0) { M.recoil = Math.max(0, M.recoil - dt * 4); M.tube.position.y = M.c.y - M.recoil * 0.08; }
      if (!live.length) { M.fireT = Math.max(M.fireT, rnd(3, 8)); continue; }
      if ((M.fireT -= dt) > 0) continue;
      M.fireT = rnd(9, 16);
      // On a knot of them: wherever two or three are bunched up, or failing that anyone.
      let best = live[(Math.random() * live.length) | 0], bn = 0;
      for (let k = 0; k < 6; k++) {
        const e = live[(Math.random() * live.length) | 0];
        const n = live.filter((o) => o.pos.distanceToSquared(e.pos) < 64).length;
        if (n > bn) { bn = n; best = e; }
      }
      M.tube.rotation.y = Math.atan2(best.pos.x - M.c.x, best.pos.z - M.c.z);
      M.recoil = 1;
      M.muzzle.getWorldPosition(_v);
      for (let i = 0; i < 6; i++) g.particles.smoke.spawn(_v, { x: (Math.random() - 0.5), y: 1.5 + Math.random(), z: (Math.random() - 0.5) }, 0.35, 0xa8a49a, 2.5);
      g.particles.fire.spawn(_v, { x: 0, y: 2, z: 0 }, 0.25, 0xffc060, 0.08);
      g.audio.mortarThump(_v.distanceTo(g.playerPos), g.panOf(_v));
      // Mortars are not precise: within a few metres, more with poor visibility.
      const err = rnd(1.5, 7) * (1 + (1 - g.weather.visibility) * 0.6);
      const a = Math.random() * Math.PI * 2;
      const p = new THREE.Vector3(best.pos.x + Math.cos(a) * err, 0, Math.min(-16, best.pos.z + Math.sin(a) * err));
      g.shells.push({ pos: p, t: rnd(6, 8), r: 4, p: 7, friendly: true, ours: 'mortar' });
    }
    // The crews shift about now and then, so they don't stand like posts.
    for (const P of [...this.mortars, ...this.guns]) for (const m of P.crew) {
      m.t += dt;
      if (P.recoil > 0.8 || Math.random() < dt * 0.05) animateSoldier(m.rig, m.pose, m.t, 0.3);
    }
  }
}

/** The front line's z at `x`, following the three nests. */
function lineZ(x) {
  const s = STATION_SITES;
  if (x <= s[0].x) return s[0].z;
  if (x >= s[2].x) return s[2].z;
  const a = x < s[1].x ? s[0] : s[1], b = x < s[1].x ? s[1] : s[2];
  return a.z + (b.z - a.z) * (x - a.x) / (b.x - a.x);
}
