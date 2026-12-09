import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { heightAt, waterLevel } from './terrain.js';
import { WIRE_LINES } from './environment.js';
import { GROUP } from './soldier.js';
import { disposeTree } from './dispose.js';

// Attack dogs: released in packs, they sprint at a nest in a weaving line, leap the wire and
// go over the sandbags at whoever is behind them. Small, fast and low: hard to hit.
// Local +Z is forward, like the soldiers.

const lam = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const COATS = [
  { back: 0x1d1a16, body: 0x8a5a2c, muzzle: 0x2a221a }, // shepherd: black saddle, tan
  { back: 0x2b2620, body: 0x6e5a40, muzzle: 0x231d17 }, // sable
  { back: 0x161412, body: 0x2a2420, muzzle: 0x161412 }, // black
];
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const SPEED = 9.2, MAUL_RANGE = 1.6;

function part(geo, mat, x, y, z, parent, hit, owner) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  if (hit) { m.userData.dog = owner; m.userData.part = hit; owner.hitMeshes.push(m); }
  return m;
}

function buildDog(d) {
  const coat = COATS[(Math.random() * COATS.length) | 0];
  const back = lam(coat.back), body = lam(coat.body), dark = lam(coat.muzzle);
  const root = new THREE.Group();
  const torso = new THREE.Group(); torso.position.y = 0.6; root.add(torso);
  part(new THREE.BoxGeometry(0.3, 0.3, 0.78), body, 0, 0, 0, torso, 'body', d);
  part(new THREE.BoxGeometry(0.31, 0.1, 0.62), back, 0, 0.13, -0.04, torso);          // saddle
  part(new THREE.BoxGeometry(0.32, 0.36, 0.3), body, 0, 0.02, 0.32, torso, 'body', d); // deep chest
  const neck = new THREE.Group(); neck.position.set(0, 0.12, 0.42); torso.add(neck);
  part(new THREE.BoxGeometry(0.17, 0.26, 0.2), body, 0, 0.1, 0.05, neck).rotation.x = -0.5;
  const head = new THREE.Group(); head.position.set(0, 0.24, 0.16); neck.add(head);
  part(new THREE.BoxGeometry(0.2, 0.19, 0.22), body, 0, 0, 0, head, 'head', d);
  part(new THREE.BoxGeometry(0.11, 0.1, 0.2), dark, 0, -0.04, 0.18, head, 'head', d);  // muzzle
  const jaw = part(new THREE.BoxGeometry(0.09, 0.04, 0.16), dark, 0, -0.1, 0.15, head);
  for (const sx of [-0.06, 0.06]) {
    const ear = part(new THREE.ConeGeometry(0.045, 0.13, 4), back, sx, 0.15, -0.03, head);
    ear.rotation.z = -sx * 2;
  }
  const tail = new THREE.Group(); tail.position.set(0, 0.08, -0.4); torso.add(tail);
  part(new THREE.BoxGeometry(0.06, 0.06, 0.42), back, 0, 0, -0.2, tail);
  // Legs: hip and knee joints.
  const legs = [];
  for (const [lx, lz, front] of [[-0.11, 0.3, true], [0.11, 0.3, true], [-0.11, -0.3, false], [0.11, -0.3, false]]) {
    const hip = new THREE.Group(); hip.position.set(lx, -0.08, lz); torso.add(hip);
    part(new THREE.BoxGeometry(0.08, 0.3, 0.11), front ? body : back, 0, -0.14, 0, hip, 'leg', d);
    const knee = new THREE.Group(); knee.position.set(0, -0.28, 0); hip.add(knee);
    part(new THREE.BoxGeometry(0.06, 0.26, 0.07), body, 0, -0.12, 0, knee, 'leg', d);
    part(new THREE.BoxGeometry(0.07, 0.04, 0.1), dark, 0, -0.25, 0.02, knee);
    legs.push({ hip, knee, front });
  }
  return { root, torso, neck, head, jaw, tail, legs };
}

export class Dog {
  constructor(game, x, z, target) {
    this.game = game;
    this.hitMeshes = [];
    this.rig = buildDog(this);
    this.pos = new THREE.Vector3(x, heightAt(x, z), z);
    this.vel = new THREE.Vector3();
    this.target = target;
    this.alive = true; this.done = false; this.hp = 55 + Math.random() * 20;
    this.state = 'run'; this.phase = Math.random() * 6;
    this.speed = SPEED * (0.9 + Math.random() * 0.22);
    this.voice = 0.85 + Math.random() * 0.35;
    this.barkT = Math.random() * 2; this.biteT = 0.5; this.jumpT = 0; this.jumped = [];
    this.weave = Math.random() * 6; this.lane = (Math.random() - 0.5) * 14;
    this.heading = Math.PI; this.wadeT = 0;
    this.body = null; this.deadT = 0;
    const s = 0.92 + Math.random() * 0.16;
    this.rig.root.scale.setScalar(s);
    game.scene.add(this.rig.root);
  }

  /** Centre of the body (what crews aim at and what bullets have to hit). */
  center(out) { return this.rig.torso.getWorldPosition(out); }

  /** Where it goes for the man behind the gun: on top of the parapet, in front of him. */
  maulSpot(out) {
    const st = this.target, f = st.facing;
    return out.set(st.pos.x - Math.sin(f) * MAUL_RANGE, st.ground + 0.32, st.pos.z - Math.cos(f) * MAUL_RANGE);
  }

  update(dt) {
    const g = this.game;
    if (!this.alive) { this.updateDead(dt); return; }
    if (this.target.overrun || (!this.target.isPlayer && !this.target.crew.alive)) this.target = g.pickStation(this.pos);
    const r = this.rig;
    const dist = Math.hypot(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z);
    const pd = this.pos.distanceTo(g.playerPos), pan = g.panOf(this.pos);
    this.barkT -= dt;
    // The recorded bark at most every fifteen seconds (the cue sheet); the synthesized one often.
    if (this.barkT <= 0 && this.state !== 'maul') { this.barkT = g.audio.hasFx('dog_alert') ? 15 + Math.random() * 4 : 0.8 + Math.random() * 2.2; g.audio.bark(pd, pan, this.voice); }

    if (this.state === 'run') {
      // Closing in, it growls.
      if (!this.growled && dist < 22) { this.growled = true; g.audio.growl(pd, pan, this.voice); }
      // Weave toward the nest; the lane closes in as it gets near.
      const k = THREE.MathUtils.clamp((dist - 8) / 60, 0, 1);
      const tx = this.target.pos.x + this.lane * k + Math.sin(g.time * 2.3 + this.weave) * 2.5 * k;
      const tz = this.target.pos.z - MAUL_RANGE;
      let want = Math.atan2(tx - this.pos.x, tz - this.pos.z);
      let dh = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
      this.heading += THREE.MathUtils.clamp(dh, -dt * 5, dt * 5);
      // Water and mud slow it right down.
      const depth = waterLevel(this.pos.x, this.pos.z) - this.pos.y;
      let sp = this.speed * (1 - 0.3 * g.weather.mud);
      if (depth > 0) {
        sp *= Math.max(0.3, 1 - depth * 1.2);
        if ((this.wadeT -= dt) <= 0) { this.wadeT = 0.25; g.particles.splash(_v.set(this.pos.x, this.pos.y + depth, this.pos.z), 0.4); g.audio.wade(pd, pan); }
      }
      // Clear the wire with a bound.
      for (const wz of WIRE_LINES) {
        if (!this.jumped.includes(wz) && this.pos.z > wz - 3.5 && this.pos.z < wz) { this.jumped.push(wz); this.jumpT = 0.6; }
      }
      if (this.jumpT > 0) { this.jumpT -= dt; sp *= 1.15; }
      this.vel.set(Math.sin(this.heading) * sp, 0, Math.cos(this.heading) * sp);
      this.pos.addScaledVector(this.vel, dt);
      this.pos.y = heightAt(this.pos.x, this.pos.z);
      this.phase += dt * sp * 1.55;
      this.gallop(this.jumpT > 0 ? 0.5 : 1);
      const hop = this.jumpT > 0 ? Math.sin(Math.PI * (1 - this.jumpT / 0.6)) * 1.0 : Math.abs(Math.sin(this.phase)) * 0.07;
      r.root.position.set(this.pos.x, this.pos.y + hop, this.pos.z);
      r.root.rotation.y = this.heading;
      if (dist < 6.5) {
        // The final lunge over the sandbags.
        this.state = 'leap'; this.leapT = 0; this.leapFrom = this.pos.clone();
        this.maulSpot(this.leapTo = new THREE.Vector3());
        g.audio.snarl(pd, pan, this.voice); this.voxAt = g.time + 1.1;
      }
    } else if (this.state === 'leap') {
      this.leapT += dt / 0.45;
      const u = Math.min(1, this.leapT);
      this.pos.lerpVectors(this.leapFrom, this.leapTo, u);
      r.root.position.set(this.pos.x, this.pos.y + Math.sin(u * Math.PI) * 1.1, this.pos.z);
      this.heading = Math.atan2(this.leapTo.x - this.leapFrom.x, this.leapTo.z - this.leapFrom.z);
      r.root.rotation.y = this.heading;
      r.torso.rotation.x = -0.35 + u * 0.5;
      for (const l of r.legs) { l.hip.rotation.x = l.front ? -1.1 : 0.9; l.knee.rotation.x = l.front ? 0.2 : -0.3; }
      if (u >= 1) { this.state = 'maul'; this.biteT = 0.2; }
    } else if (this.state === 'maul') {
      // Up on the parapet, tearing at the gunner: shake, snarl, bite.
      const st = this.target;
      this.maulSpot(this.pos);
      this.phase += dt * 14;
      this.heading = st.facing + Math.PI;
      r.root.position.set(this.pos.x + Math.sin(this.phase) * 0.05, this.pos.y + Math.abs(Math.sin(this.phase * 0.5)) * 0.06, this.pos.z);
      r.root.rotation.y = this.heading + Math.sin(this.phase * 0.7) * 0.25;
      r.torso.rotation.x = 0.25;
      r.neck.rotation.x = 0.5 + Math.sin(this.phase) * 0.25;
      r.head.rotation.z = Math.sin(this.phase * 1.3) * 0.4;
      r.jaw.rotation.x = Math.max(0, Math.sin(this.phase * 1.7)) * 0.6;
      for (const l of r.legs) { l.hip.rotation.x = l.front ? -0.6 : 0.4; l.knee.rotation.x = l.front ? 0.5 : -0.6; }
      this.biteT -= dt;
      if (this.biteT <= 0) {
        this.biteT = 0.55 + Math.random() * 0.4;
        // Snarls and growls as it bites, one finishing before the next.
        if (g.time >= (this.voxAt || 0)) {
          if (Math.random() < 0.6) g.audio.snarl(pd, pan, this.voice); else g.audio.growl(pd, pan, this.voice);
          this.voxAt = g.time + 0.9;
        }
        if (st.isPlayer) { g.damage(5 + Math.round(Math.random() * 4), false, this.pos); g.shake = Math.min(1.2, g.shake + 0.35); g.hud.dirt(0.15); }
        else st.hurt(9, 'shot');
        this.center(_v); g.particles.blood(_v, _v2.set(0, 0.5, 0));
        if (st.isPlayer && !g.dogWarned) { g.dogWarned = true; g.notify('A dog is on you: shoot it off the parapet!', 'bad'); }
      }
      // Nobody left to fight in this nest: go for the next one.
      if (!st.isPlayer && !st.crew.alive) { this.state = 'run'; this.target = g.pickStation(this.pos); this.jumped = WIRE_LINES.slice(); }
    }
    r.tail.rotation.x = 0.5 + Math.sin(this.phase * 2) * 0.2;
  }

  /** Rotary gallop: back legs drive together, front legs reach. */
  gallop(k) {
    const r = this.rig, p = this.phase;
    r.legs.forEach((l, i) => {
      const off = (l.front ? 0 : Math.PI) + (i % 2) * 0.35;
      const s = Math.sin(p + off);
      l.hip.rotation.x = s * 0.85 * k;
      l.knee.rotation.x = (l.front ? 1 : -1) * Math.max(0, -Math.cos(p + off)) * 0.9 * k;
    });
    r.torso.rotation.x = Math.sin(p * 2) * 0.07 * k;
    r.neck.rotation.x = -Math.sin(p * 2 + 0.5) * 0.1;
    r.jaw.rotation.x = 0.25;
  }

  /** A bullet hit. Returns true if it killed. */
  hit(part, point, dir, mine) {
    const g = this.game;
    g.particles.blood(point, dir);
    this.hp -= part === 'head' ? 200 : part === 'body' ? 50 : 28;
    if (mine) { g.audio.hitMarker(); g.hud.hitMarker(this.hp <= 0); }
    if (this.hp > 0) {
      g.audio.yelp(this.pos.distanceTo(g.playerPos), g.panOf(this.pos), this.voice * 1.1);
      if (this.state === 'run') this.heading += (Math.random() - 0.5) * 1.2; // flinches off its line
      return false;
    }
    this.kill(_v.copy(dir).multiplyScalar(part === 'head' ? 60 : 90), point);
    return true;
  }

  /** Dies: becomes a physics body that tumbles with the hit and settles. */
  kill(impulse, point = null) {
    const g = this.game;
    if (!this.alive) return;
    this.alive = false;
    g.audio.yelp(this.pos.distanceTo(g.playerPos), g.panOf(this.pos), this.voice * 1.3);
    const r = this.rig;
    r.root.updateMatrixWorld(true);
    this.center(_v);
    const b = new CANNON.Body({ mass: 28, material: g.bodyMat, linearDamping: 0.2, angularDamping: 0.4,
      collisionFilterGroup: GROUP.DEBRIS, collisionFilterMask: GROUP.GROUND | GROUP.RAGDOLL });
    b.addShape(new CANNON.Box(new CANNON.Vec3(0.17, 0.2, 0.48)));
    b.position.set(_v.x, _v.y, _v.z);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r.torso.rotation.x, r.root.rotation.y, 0));
    b.quaternion.set(q.x, q.y, q.z, q.w);
    b.velocity.set(this.vel.x * 0.8, this.vel.y, this.vel.z * 0.8);
    const at = point ? new CANNON.Vec3(point.x, point.y, point.z) : b.position;
    b.applyImpulse(new CANNON.Vec3(impulse.x, impulse.y + 25, impulse.z), at);
    g.world.addBody(b);
    this.body = b;
    // Re-parent the torso so it follows the body; the legs go limp.
    r.root.position.set(0, 0, 0); r.root.rotation.set(0, 0, 0);
    r.torso.position.set(0, 0, 0); r.torso.rotation.set(0, 0, 0);
    for (const l of r.legs) { l.hip.rotation.x = (Math.random() - 0.5) * 1.2; l.knee.rotation.x = (Math.random() - 0.5) * 1.2; }
    r.neck.rotation.x = 0.8; r.jaw.rotation.x = 0.4;
    this.deadT = 0;
  }

  /** Blast: dies and is thrown. */
  blast(center, power) {
    _v.copy(this.pos).sub(center); _v.y = 0;
    const d = _v.length() || 1;
    _v.multiplyScalar(power * 18 / d); _v.y = power * 14;
    this.kill(_v);
  }

  updateDead(dt) {
    const b = this.body, r = this.rig;
    if (!b) return;
    this.deadT += dt;
    r.root.position.set(b.position.x, b.position.y, b.position.z);
    r.root.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    // Settled: drop the physics, leave the carcass where it lies.
    if (this.deadT > 7 || (this.deadT > 1.5 && b.velocity.lengthSquared() < 0.05)) {
      this.game.world.removeBody(b);
      this.body = null;
      this.pos.set(b.position.x, b.position.y, b.position.z);
    }
  }

  dispose() {
    if (this.body) this.game.world.removeBody(this.body);
    disposeTree(this.rig.root);
    this.done = true;
  }
}

/** Release a pack at one nest. */
export function releasePack(game, n, target) {
  const x0 = THREE.MathUtils.clamp(target.pos.x + (Math.random() - 0.5) * 50, -60, 60);
  const z0 = -100 - Math.random() * 12;
  const pack = [];
  for (let i = 0; i < n; i++) pack.push(new Dog(game, x0 + (Math.random() - 0.5) * 8, z0 - Math.random() * 6, target));
  return pack;
}
