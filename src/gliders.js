// Gliders. From the fourth wave, cast off from their tugs far out over the enemy's side, big
// plywood-and-canvas gliders come in silently over our line and land behind it, each carrying a
// section of assault troops. All you hear is the rush of air over the wings. They swing down onto
// open ground behind the nests, slam down, skid to a stop, and the men pour out of the doors and
// attack the nests from behind.
//
// The gliders take damage. Rounds tear through the skin and splinter the frame, and men inside
// are hit as they sit there (each hit can kill one). A wing hit hard enough loses its tip and the
// glider drops and slews off line; hits on the cockpit can kill the pilot and send it diving into
// the ground. Shot to pieces in the air it breaks up and falls. A badly damaged glider lands hard:
// it crashes, the undercarriage gives way and a wing snaps, and some of the men aboard are killed.
// Shells and bombs on a glider on the ground wreck it and kill the men still inside. The wreck
// stays on the field as cover.
import * as THREE from 'three';
import { heightAt, waterLevel } from './terrain.js';
import { disposeTree } from './dispose.js';

const ALT = 95;            // where they cast off
const SPEED = 31;          // gliding (m/s)
const SLOPE = 0.2;         // glide path: metres down for every metre on
const MEN = 9;             // a section aboard
const HP = 150;
const _v = new THREE.Vector3(), _q = new THREE.Vector3();
const lam = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });

export class Gliders {
  constructor(game) {
    this.game = game;
    this.list = [];      // in the air or on the ground
    this.pieces = [];    // wing tips shot away, fluttering down
    this.t = Infinity; this.flight = 0;
  }

  reset() {
    for (const gl of this.list) disposeTree(gl.group);
    for (const gl of this.list) gl.rush && gl.rush.stop();
    for (const q of this.pieces) disposeTree(q.m);
    this.list = []; this.pieces = [];
    this.t = Infinity;
  }

  /** A wave starts: from the fourth wave, by day or night, a flight of gliders may come in. */
  wave(w) {
    const g = this.game;
    this.t = Infinity;
    if (w < 4) return;
    let chance = g.arcadeOn ? 0.6 : 0.4;
    if (g.paras.t < Infinity) chance *= 0.4;   // rarely both in one wave
    if (Math.random() > chance) return;
    this.t = 22 + Math.random() * 30;
    this.flight = Math.min(g.arcadeOn ? 3 : 2, 1 + Math.floor((w - 4) / 3) + (g.arcadeOn && w >= 6 ? 1 : 0));
  }

  /** Still to come, or men still aboard: the wave isn't over. */
  pending() { return this.t < Infinity || this.list.some((gl) => gl.men > 0 && gl.state !== 'wreck'); }

  /** Gliders in the air (our crews and the minimap treat them like aircraft). */
  get airborne() { return this.list.filter((gl) => gl.alive && (gl.state === 'glide' || gl.state === 'dive')); }

  launch() {
    const g = this.game;
    const x0 = (Math.random() - 0.5) * 50;
    for (let i = 0; i < this.flight; i++) {
      // Where it means to put down: open ground behind the nests, clear of water and houses.
      let lx = 0, lz = 0;
      for (let k = 0; k < 12; k++) {
        lx = THREE.MathUtils.clamp(x0 + (i - (this.flight - 1) / 2) * 34 + (Math.random() - 0.5) * 16, -60, 60);
        lz = 22 + Math.random() * 22;
        if (waterLevel(lx, lz) < heightAt(lx, lz) - 0.2 && !(g.env.houses || []).some((h) => Math.hypot(h.x - lx, h.z - lz) < Math.max(h.L, h.W) * 0.5 + 12)) break;
      }
      const gl = new Glider(g, lx, lz, -460 - i * 60 - Math.random() * 20);
      this.list.push(gl);
    }
    if (!g.radio.voCue('gliders_inbound')) g.radio.say('glider-warn', 'OP', 'Gliders! Coming in silent over the line', 'bad', 0, 9);
    g.hud.banner('GLIDERS!', 2.4);
    if (!g.gliderHint) { g.gliderHint = true; g.notify('Gliders landing behind the line: shoot them up as they come over. Every hit can kill a man aboard', 'info'); }
  }

  update(dt) {
    const g = this.game;
    if (!g.over && !g.inBreak && (this.t -= dt) <= 0) { this.t = Infinity; this.launch(); }
    for (const gl of this.list) gl.update(dt);
    // Old wrecks go eventually (a few at most).
    while (this.list.filter((gl) => gl.state === 'wreck' || gl.state === 'empty').length > 4) {
      const i = this.list.findIndex((gl) => gl.state === 'wreck' || gl.state === 'empty');
      const old = this.list.splice(i, 1)[0];
      disposeTree(old.group);
      g.wreckProps = g.wreckProps.filter((m) => !old.hitMeshes.includes(m));
    }
    // Wing tips shot away: tumbling down, then lying where they fell.
    for (const q of this.pieces) {
      const gy = heightAt(q.m.position.x, q.m.position.z) + 0.15;
      if (q.m.position.y > gy) {
        q.v.y -= 6 * dt; q.v.x *= 1 - dt * 0.8; q.v.z *= 1 - dt * 0.8;
        q.m.position.addScaledVector(q.v, dt);
        q.m.rotation.x += q.spin * dt; q.m.rotation.z += q.spin * 0.7 * dt;
        if (q.m.position.y <= gy) { q.m.position.y = gy; q.m.rotation.x = 0; q.m.rotation.z = (Math.random() - 0.5) * 0.3; }
      } else if ((q.life -= dt) <= 0) { q.done = true; disposeTree(q.m); }
    }
    this.pieces = this.pieces.filter((q) => !q.done);
  }

  /** A shell or bomb: gliders on or near the ground are smashed, the men in them with them. */
  blast(pos, radius, power) {
    for (const gl of this.list) gl.onBlast(pos, radius, power);
  }

  /** Cover on the field: landed gliders and their wrecks. */
  hulks() { return this.list.filter((gl) => gl.state !== 'glide' && gl.state !== 'dive'); }
}

export class Glider {
  constructor(game, lx, lz, z0) {
    this.game = game; this.kind = 'glider';
    this.alive = true; this.state = 'glide';
    this.hp = HP; this.maxHp = HP; this.radius = 11;
    this.men = MEN + (game.wave >= 7 ? 2 : 0);
    this.pilotHp = 22; this.tipHp = [30, 30]; this.tips = [true, true];
    this.land = new THREE.Vector3(lx, heightAt(lx, lz), lz);
    this.pos = new THREE.Vector3(lx + (Math.random() - 0.5) * 30, ALT, z0);
    this.vel = new THREE.Vector3(0, 0, SPEED);
    this.roll = 0; this.pitch = 0; this.yawOff = 0; this.drift = 0;
    this.smokeT = 0; this.unloadT = 0; this.hitMeshes = [];
    this.build();
    this.rush = game.audio.engine('plane', false);   // no engine: the synthesized rush of air
  }

  part(mesh, name) { mesh.userData.vehicle = this; mesh.userData.vpart = name; this.hitMeshes.push(mesh); return mesh; }

  build() {
    const g = this.game;
    const G = this.group = new THREE.Group();
    G.rotation.order = 'YXZ';
    const skin = lam(0x4a5038), pale = lam(0x8f927f), dark = lam(0x1c1e18), stripe = lam(0xc9c4a8);
    this.mats = [skin, pale];
    // A long slab-sided fuselage, a glazed nose, high wings and a tail on a slim boom.
    const fus = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.3, 11), skin); fus.position.set(0, 0, 0.5); G.add(this.part(fus, 'body'));
    const belly = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.3, 10.5), pale); belly.position.set(0, -1.2, 0.5); G.add(belly);
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.25, 2.4, 8), skin); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.1, 7.2); G.add(this.part(nose, 'cockpit'));
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 1.4), dark); glass.position.set(0, 0.85, 6.6); G.add(this.part(glass, 'cockpit'));
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.0, 7, 8), skin); boom.rotation.x = Math.PI / 2; boom.position.set(0, 0.35, -8); G.add(this.part(boom, 'body'));
    const tp = new THREE.Mesh(new THREE.BoxGeometry(7, 0.18, 1.6), skin); tp.position.set(0, 0.6, -11.2); G.add(this.part(tp, 'tail'));
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 2.0), skin); fin.position.set(0, 1.9, -11.2); G.add(this.part(fin, 'tail'));
    // Wings: an inner panel each side and an outer one that can be shot away.
    this.wings = [];
    for (const s of [-1, 1]) {
      const inner = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.3, 2.8), skin); inner.position.set(s * 4.8, 1.25, 1.8); G.add(this.part(inner, s < 0 ? 'wingL' : 'wingR'));
      const tip = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.25, 2.2), skin); tip.position.set(s * 11.2, 1.25, 1.6); G.add(this.part(tip, s < 0 ? 'tipL' : 'tipR'));
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 2.82), stripe); band.position.set(s * 4.2, 1.25, 1.8); G.add(band);
      this.wings.push({ inner, tip });
    }
    // The skid and wheels it lands on, and the doors the men come out of.
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 6), dark); skid.position.set(0, -1.5, 2.5); G.add(skid);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 8), dark); w.rotation.z = Math.PI / 2; w.position.set(s * 1.4, -1.55, 2.2); G.add(w); this.wheel = w; }
    this.door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 1.1), dark); this.door.position.set(-1.12, -0.2, 3.6); G.add(this.door);
    this.door2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 1.1), dark); this.door2.position.set(1.12, -0.2, -2.6); G.add(this.door2);
    g.scene.add(G);
    this.place();
  }

  place() {
    const G = this.group;
    G.position.copy(this.pos);
    const horiz = Math.hypot(this.vel.x, this.vel.z) || 1;
    if (this.state === 'glide' || this.state === 'dive' || this.state === 'falling') {
      this.heading = Math.atan2(this.vel.x, this.vel.z);
      this.pitch = -Math.atan2(this.vel.y, horiz);
    }
    G.rotation.set(this.pitch, (this.heading || 0) + this.yawOff, this.roll);
    G.updateMatrixWorld(true);   // rounds are traced against it before the next frame is drawn
  }

  get damaged() { return this.hp < this.maxHp * 0.6; }

  update(dt) {
    const g = this.game, p = this.pos, v = this.vel;
    const ground = heightAt(p.x, p.z);
    if (this.state === 'glide') {
      // Steer for the landing spot, down a steady glide path, flaring at the last moment.
      const dx = this.land.x - p.x, dz = this.land.z - p.z, dist = Math.hypot(dx, dz) || 1;
      const lostTips = 2 - this.tips[0] - this.tips[1];
      const want = Math.atan2(dx, dz) + this.drift;
      let h = Math.atan2(v.x, v.z);
      let dh = want - h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      h += THREE.MathUtils.clamp(dh, -0.35 * dt, 0.35 * dt);
      const sp = SPEED * (this.damaged ? 1.08 : 1);
      v.x = Math.sin(h) * sp; v.z = Math.cos(h) * sp;
      const pathY = this.land.y + 1.4 + Math.max(0, dist - 40) * SLOPE - (dist < 45 ? 2.5 : 0);
      const sink = lostTips * 4 + (this.damaged ? 1.5 : 0);
      v.y = THREE.MathUtils.clamp((pathY - p.y) * 0.9, -12, 1.5) - sink;
      // A wing tip gone: it drops that wing, slews off and comes down short.
      this.roll += ((this.tips[0] ? 0 : -0.5) + (this.tips[1] ? 0 : 0.5) - THREE.MathUtils.clamp(dh, -0.4, 0.4) * 0.8 - this.roll) * Math.min(1, dt * 1.5);
      if (lostTips) this.drift += (this.tips[0] ? 0.12 : -0.12) * dt;
      if (this.damaged) this.roll += Math.sin(g.time * 2.3 + p.x) * dt * 0.3;
      // Clear of the hills on the way in: it only puts down near where it means to.
      const near = dist < 90 || p.z > -10;
      if (!near) v.y = Math.max(v.y, (ground + 14 - p.y) * 1.5);
      this.trail(dt);
      p.addScaledVector(v, dt);
      if (near && p.y <= heightAt(p.x, p.z) + 1.5) this.touchdown();
      else if (!near) p.y = Math.max(p.y, heightAt(p.x, p.z) + 4);
    } else if (this.state === 'dive' || this.state === 'falling') {
      // Pilot dead or the airframe gone: nose down into the ground.
      v.y -= (this.state === 'falling' ? 9.8 : 6) * dt;
      v.x *= 1 - dt * 0.1; v.z *= 1 - dt * 0.1;
      this.roll += dt * this.rollRate;
      this.trail(dt);
      p.addScaledVector(v, dt);
      if (p.y <= heightAt(p.x, p.z) + 1.2) this.crash(true);
    } else if (this.state === 'slide') {
      // Down: skidding along the ground in a cloud of dust, slewing a little.
      const sp = Math.hypot(v.x, v.z);
      const ns = Math.max(0, sp - dt * (this.rough ? 18 : 13));
      v.x *= sp > 0 ? ns / sp : 0; v.z *= sp > 0 ? ns / sp : 0;
      p.x += v.x * dt; p.z += v.z * dt; p.y = heightAt(p.x, p.z) + 1.6;
      this.yawOff += this.slew * dt * (ns / SPEED);
      this.pitch += (0.05 - this.pitch) * Math.min(1, dt * 3);
      this.roll += ((this.rough ? this.rollTo : 0) - this.roll) * Math.min(1, dt * 3);
      if (Math.random() < dt * 30 * (ns / SPEED)) g.particles.dirt(_v.set(p.x + (Math.random() - 0.5) * 3, ground, p.z + (Math.random() - 0.5) * 3), 1.2);
      if (ns <= 0) { this.state = 'unload'; this.unloadT = 0.8 + Math.random() * 0.6; }
    } else if (this.state === 'unload') {
      // The doors come open and they jump down and spread out, one after another.
      this.unloadT -= dt;
      if (this.unloadT <= 0 && this.men > 0) {
        this.unloadT = 0.35 + Math.random() * 0.25;
        this.men--;
        this.disembark();
      }
      if (this.men <= 0) { this.state = this.wrecked ? 'wreck' : 'empty'; this.alive = false; this.toCover(); }
    }
    if (this.rush) {
      const d = p.distanceTo(g.playerPos);
      const flying = this.state === 'glide' || this.state === 'dive' || this.state === 'falling';
      // Only the rush of air: a low, soft roar that rises as it comes over.
      this.rush.set(flying ? Math.pow(THREE.MathUtils.clamp(1 - d / 260, 0, 1), 1.6) * 0.75 : 0, g.panOf(p), 0.32 + (this.state === 'dive' ? 0.15 : 0));
      if (!flying) { this.rush.stop(); this.rush = null; }
    }
    this.place();
  }

  /** Smoke and splinters trailing from a shot-up glider (a canvas fire once it's badly hit). */
  trail(dt) {
    const g = this.game;
    if (!this.damaged && this.state === 'glide') return;
    this.smokeT -= dt;
    if (this.smokeT > 0) return;
    this.smokeT = this.hp < this.maxHp * 0.3 ? 0.04 : 0.09;
    this.group.localToWorld(_v.set((Math.random() - 0.5) * 4, 0.5, -2));
    g.particles.smoke.spawn(_v, { x: 0, y: 0.3, z: 0 }, 0.5, this.hp < this.maxHp * 0.3 ? 0x2a2622 : 0x56524c, 3);
    if (this.hp < this.maxHp * 0.3) g.particles.fire.spawn(_v, { x: (Math.random() - 0.5), y: 0, z: (Math.random() - 0.5) }, 0.35, 0xff8a2a, 0.25);
  }

  /** Wheels on the ground: a fair landing and a long skid, or a hard one that wrecks it. */
  touchdown() {
    const g = this.game, p = this.pos;
    const hard = this.vel.y < -8 || this.hp < this.maxHp * 0.4 || !this.tips[0] || !this.tips[1];
    if (hard) { this.crash(false); return; }
    this.state = 'slide'; this.slew = (Math.random() - 0.5) * 0.25; this.rough = false;
    p.y = heightAt(p.x, p.z) + 1.6;
    this.vel.y = 0;
    g.particles.dirt(p.clone().setY(heightAt(p.x, p.z)), 2);
    g.audio.land(Math.max(0.1, 1 - p.distanceTo(g.playerPos) / 120) * 1.4, g.panOf(p));
    g.audio.branchSnap(p.distanceTo(g.playerPos), g.panOf(p));
  }

  /** It hits the ground hard: the undercarriage goes, a wing snaps, and men inside are killed.
   *  Out of control (`dive`), it smashes in and few if any come out. */
  crash(outOfControl) {
    const g = this.game, p = this.pos;
    const gy = heightAt(p.x, p.z);
    p.y = gy + 1.3;
    const d = p.distanceTo(g.playerPos);
    g.audio.treeCrash(d, g.panOf(p));
    g.audio.explosion(Math.max(30, d * 1.6), g.panOf(p), 9);
    for (let i = 0; i < 4; i++) g.particles.dirt(_v.set(p.x + (Math.random() - 0.5) * 6, gy, p.z + (Math.random() - 0.5) * 6), 2.4);
    for (let i = 0; i < 24; i++) g.particles.debris.spawn(p, { x: (Math.random() - 0.5) * 10, y: 2 + Math.random() * 6, z: (Math.random() - 0.5) * 10 }, 0.05 + Math.random() * 0.08, 0x6a5a40, 1.4);
    const before = this.men;
    // Diving in: two or three may crawl out; broken up in the air: nobody. A hard landing kills a
    // quarter to a half of them.
    if (outOfControl) this.men = this.state === 'falling' ? 0 : Math.min(before, Math.floor(Math.random() * 3));
    else this.men = Math.max(0, before - Math.ceil(before * (0.25 + Math.random() * 0.3)));
    this.killed(before - this.men, true);
    // Broken up: nose dug in, one wing snapped off, tilted over.
    this.wrecked = true;
    this.pitch = outOfControl ? 0.35 : 0.12; this.rollTo = (Math.random() < 0.5 ? -1 : 1) * (outOfControl ? 0.45 : 0.25); this.roll = this.rollTo;
    const s = Math.random() < 0.5 ? 0 : 1;
    this.wings[s].tip.visible = false; this.tips[s] = false;
    this.wings[s].inner.rotation.z = (s ? -1 : 1) * 0.35;
    if (outOfControl || this.hp < this.maxHp * 0.3) g.addFire(p.clone().setY(gy), 30 + Math.random() * 20, 1.1);
    if (this.alive && this.state !== 'falling') g.vehicleDestroyed(this, outOfControl ? 700 : 350, outOfControl ? 'GLIDER DOWN' : 'GLIDER CRASH-LANDED');
    if (this.men === 0) { this.state = 'wreck'; this.alive = false; this.toCover(); this.vel.set(0, 0, 0); return; }
    if (outOfControl) { this.state = 'unload'; this.unloadT = 2 + Math.random(); this.alive = true; this.vel.set(0, 0, 0); return; }
    // A short, ploughing skid, then the survivors stagger out.
    this.state = 'slide'; this.rough = true; this.slew = (Math.random() - 0.5) * 0.8;
    this.vel.y = 0; this.vel.multiplyScalar(0.45);
  }

  /** Men aboard killed by fire, a crash or a blast. */
  killed(n, quiet) {
    if (n <= 0) return;
    const g = this.game;
    g.score += 60 * n;
    g.kills += n;
    if (!quiet && n > 0) g.hud.popup(n > 1 ? `${n} MEN ABOARD HIT` : 'MAN ABOARD HIT');
  }

  /** One man out of the door, onto the ground, and on at the nests from behind. */
  disembark() {
    const g = this.game;
    if (g.over) return;
    const left = (this.men & 1) === 0;
    this.group.localToWorld(_v.set(left ? -2.4 : 2.4, 0, left ? 3.6 : -2.6));
    const e = g.spawnEnemy({ weapon: Math.random() < 0.5 ? 'smg' : 'rifle', x: _v.x, z: _v.z });
    e.pos.set(_v.x + (Math.random() - 0.5), heightAt(_v.x, _v.z), _v.z + (Math.random() - 0.5));
    e.rig.root.position.copy(e.pos);
    e.landed = true; e.glider = true;
    e.paraSide = e.pos.x > g.playerPos.x ? 1 : -1;
    e.target = g.pickStation(e.pos);
    e.state = 'fall'; e.stateT = 0.3;
    if (!this.warned) {
      this.warned = true;
      g.radio.say('glider-down', 'HQ', 'Glider down behind the line! Troops coming out', 'bad', 0, 9);
    }
  }

  /** Bullets punch through plywood and canvas: splinters, and the men inside are hit. */
  onBullet(part, point, dir, byPlayer) {
    const g = this.game;
    if (this.state === 'wreck' || this.state === 'empty') return;
    for (let i = 0; i < 3; i++) g.particles.debris.spawn(point, { x: dir.x * 3 + (Math.random() - 0.5) * 2, y: (Math.random() - 0.3) * 2, z: dir.z * 3 + (Math.random() - 0.5) * 2 }, 0.03, Math.random() < 0.5 ? 0x8a7a58 : 0x4a5038, 0.9);
    if (byPlayer) { g.audio.hitMarker(); g.hud.hitMarker(false); }
    const airborne = this.state === 'glide';
    // The other nests' crews put rounds into it too, but a glider takes a lot of stopping: it's
    // your gun that decides whether it gets down.
    const k = byPlayer ? 1 : 0.3;
    this.hp -= (part === 'cockpit' ? 6 : 4) * k;
    if (part === 'body' && this.men > 0 && Math.random() < (airborne ? 0.3 : 0.22) * k) {
      this.men--; this.killed(1, !byPlayer);
    }
    if (airborne && part === 'cockpit' && (this.pilotHp -= 5 * k) <= 0) {
      // The pilot is hit: it noses over and dives in.
      this.state = 'dive'; this.rollRate = (Math.random() - 0.5) * 1.2;
      if (byPlayer) g.hud.popup('PILOT HIT!');
      g.vehicleDestroyed(this, byPlayer ? 900 : 300, 'GLIDER GOING IN');
      this.alive = false;
      return;
    }
    if (airborne && (part === 'tipL' || part === 'tipR')) {
      const s = part === 'tipL' ? 0 : 1;
      if (this.tips[s] && (this.tipHp[s] -= 6 * k) <= 0) this.loseTip(s);
    }
    if (this.hp <= 0 && airborne) this.breakUp(byPlayer);
    else if (this.hp <= 0 && this.state === 'unload' && this.men > 0) {
      // Riddled on the ground: the men inside are cut down before they get out.
      this.killed(Math.min(this.men, 2), !byPlayer); this.men = Math.max(0, this.men - 2);
    }
  }

  /** A wing tip shot away: it flutters down, and the glider drops a wing. */
  loseTip(s) {
    const g = this.game, tip = this.wings[s].tip;
    this.tips[s] = false;
    tip.getWorldPosition(_v);
    tip.visible = false;
    const piece = new THREE.Mesh(tip.geometry, tip.material); piece.position.copy(_v); piece.rotation.copy(this.group.rotation);
    g.scene.add(piece);
    g.gliders.pieces.push({ m: piece, v: this.vel.clone().multiplyScalar(0.5), spin: (Math.random() - 0.5) * 6, life: 60 });
    for (let i = 0; i < 10; i++) g.particles.debris.spawn(_v, { x: (Math.random() - 0.5) * 4, y: Math.random() * 2, z: (Math.random() - 0.5) * 4 }, 0.06, 0x6a5a40, 1.2);
    g.hud.popup('WING SHOT AWAY');
  }

  /** Shot to pieces in the air: it breaks up and falls. */
  breakUp(byPlayer) {
    const g = this.game;
    this.state = 'falling'; this.alive = false;
    this.rollRate = (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random());
    this.vel.y = Math.min(this.vel.y, 0);
    for (const s of [0, 1]) if (this.tips[s] && Math.random() < 0.6) this.loseTip(s);
    g.vehicleDestroyed(this, byPlayer ? 1000 : 400, 'GLIDER SHOT DOWN');
  }

  onBlast(pos, radius, power) {
    if (this.state === 'wreck' || this.state === 'empty') return;
    const d = pos.distanceTo(this.pos);
    if (d > radius + 5) return;
    const k = THREE.MathUtils.clamp(1 - d / (radius + 5), 0, 1);
    this.hp -= power * 12 * k;
    if (this.state === 'glide') { if (this.hp <= 0) this.breakUp(false); return; }
    // On the ground: the men still inside are killed or wounded.
    const n = Math.min(this.men, Math.round(this.men * k * 1.2));
    if (n > 0) { this.men -= n; this.killed(n, false); }
    if (k > 0.5 && !this.wrecked) {
      this.wrecked = true;
      const s = Math.random() < 0.5 ? 0 : 1;
      this.wings[s].tip.visible = false; this.tips[s] = false;
      this.roll = (s ? 1 : -1) * 0.2;
      this.game.addFire(this.pos.clone().setY(heightAt(this.pos.x, this.pos.z)), 25, 1);
    }
  }

  /** Landed and empty, or wrecked: a hulk that stops bullets and gives cover. */
  toCover() {
    const g = this.game;
    for (const m of this.hitMeshes) { if (!m.visible) continue; m.userData.vehicle = null; m.userData.surface = 'wood'; g.wreckProps.push(m); }
  }
}
