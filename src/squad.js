import * as THREE from 'three';
import { heightAt, waterLevel, STATION_SITES } from './terrain.js';
import { buildSoldier, animateSoldier, Ragdoll, rollLook } from './soldier.js';
import { rollBody } from './personality.js';
import { pickName, releaseName } from './stations.js';
import { FOXHOLES } from './ourline.js';

// Riflemen of our own line. They hold the ground between and around the gun nests: each picks
// a firing spot, lies prone, kneels or stands at the parapet and works his bolt, one aimed shot
// at a time. Every so often he shifts position, sprinting bent low or, under fire, crawling.
// Enemy riflemen shoot back at them; shells and grenades kill them. More come up between waves.

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp;
const REAR_Z = 17;

/** The front line's z at `x`, following the three nests. */
function lineZ(x) {
  const s = STATION_SITES;
  if (x <= s[0].x) return s[0].z;
  if (x >= s[2].x) return s[2].z;
  const a = x < s[1].x ? s[0] : s[1], b = x < s[1].x ? s[1] : s[2];
  return a.z + (b.z - a.z) * (x - a.x) / (b.x - a.x);
}

/** A firing position along the line, clear of the nests and their guns. */
function pickSpot(nearX = null) {
  // Most of the time a foxhole or a wall of bags, if there is one near where he is.
  const holes = FOXHOLES.filter((h) => nearX === null || Math.abs(h.x - nearX) < 16);
  if (holes.length && Math.random() < 0.7) {
    const h = holes[(Math.random() * holes.length) | 0];
    const x = h.x + (Math.random() - 0.5) * 0.9, z = h.z + 0.1 + Math.random() * 0.4;
    const p = new THREE.Vector3(x, heightAt(x, z), z); p.dug = true;
    return p;
  }
  for (let i = 0; i < 12; i++) {
    const x = nearX === null ? (Math.random() - 0.5) * 96 : clamp(nearX + (Math.random() - 0.5) * 22, -50, 50);
    if (STATION_SITES.some((s) => Math.abs(s.x - x) < (s.shelter ? 6.5 : 4.5))) continue; // not in a gun's house
    const z = lineZ(x) + 0.6 + Math.random() * 2.6;
    if (waterLevel(x, z) > heightAt(x, z)) continue;
    return new THREE.Vector3(x, heightAt(x, z), z);
  }
  return new THREE.Vector3(12, heightAt(12, 2), 2);
}

export class Rifleman {
  constructor(game, fromRear = false) {
    this.game = game; this.alive = true; this.done = false;
    const exp = Math.random();
    const name = pickName();
    this.crew = { name, rank: exp > 0.85 ? 'Cpl.' : 'Pvt.', exp, skill: clamp(0.3 + exp * 0.5 + (Math.random() - 0.5) * 0.3, 0.2, 0.92), kills: 0 };
    this.body = rollBody();
    this.rig = buildSoldier({ ally: true, weapon: 'rifle', scale: this.body.size, build: this.body.build,
      look: rollLook({ ally: true, archetype: exp > 0.72 ? 'veteran' : exp < 0.2 ? 'recruit' : 'regular' }), stripes: this.crew.rank === 'Cpl.' ? 2 : 0,
      lean: 0.32 + Math.random() * 0.15 });
    this.spot = pickSpot();
    this.pos = fromRear ? new THREE.Vector3(clamp(this.spot.x + (Math.random() - 0.5) * 20, -60, 60), 0, REAR_Z + Math.random() * 3) : this.spot.clone();
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    this.state = fromRear ? 'move' : 'fire';
    this.posture = this.pickPosture();
    this.hp = 100; this.wounded = false; this.suppress = 0; this.downT = 0;
    this.phase = Math.random() * 6; this.yaw = Math.PI; this.zig = 0; this.zigT = 0;
    this.fireT = 1 + Math.random() * 2; this.relocT = 12 + Math.random() * 18; this.target = null; this.scanT = 0;
    this.flashT = 0; // he just fired: the muzzle flash gives him away
    this.speed = (3.4 + Math.random() * 0.8) * (1 + (this.body.size - 1) * 0.35) * (1 - (this.body.build - 1) * 0.4);
    this.rig.root.position.copy(this.pos);
    game.scene.add(this.rig.root);
  }

  pickPosture() {
    const r = Math.random();
    return r < 0.5 ? 'prone' : r < 0.85 ? 'kneel' : 'stand';
  }

  /** How exposed he is to enemy fire (scales their hit chance). */
  get exposure() {
    if (this.state === 'down' || this.state === 'crawl') return 0.2;
    if (this.state === 'move') return 0.7;
    // Behind the bags of a foxhole he shows little more than his helmet and rifle.
    if (this.spot.dug && this.pos.distanceToSquared(this.spot) < 1) return this.posture === 'prone' ? 0.18 : this.posture === 'kneel' ? 0.25 : 0.4;
    return this.posture === 'prone' ? 0.3 : this.posture === 'kneel' ? 0.55 : 0.8;
  }

  update(dt) {
    if (!this.alive) return;
    const g = this.game;
    this.suppress = Math.max(0, this.suppress - dt * 0.5);
    this.flashT = Math.max(0, this.flashT - dt);
    const root = this.rig.root;
    const blend = Math.min(1, dt * 10);
    if (this.state === 'down') {
      // Face in the dirt until the fire slackens.
      this.downT -= dt;
      animateSoldier(this.rig, 'prone', this.phase, blend);
      if (this.downT <= 0) this.state = this.resume || 'fire';
    } else if (this.state === 'move' || this.state === 'crawl') {
      const crawl = this.state === 'crawl';
      const dx = this.spot.x - this.pos.x, dz = this.spot.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.5) {
        this.state = 'fire'; this.posture = crawl ? 'prone' : this.pickPosture();
        this.fireT = 0.8 + Math.random() * 1.2; this.relocT = 14 + Math.random() * 20; this.shots = 0;
      } else {
        let hx = dx / d, hz = dz / d;
        if (!crawl && d > 5) {
          this.zigT -= dt;
          if (this.zigT <= 0) { this.zigT = 0.6 + Math.random(); this.zig = (Math.random() - 0.5) * 0.8; }
          hx += -hz * this.zig; hz += hx * this.zig; const l = Math.hypot(hx, hz); hx /= l; hz /= l;
        }
        let sp = (crawl ? 0.75 : this.speed * (d < 3 ? 0.6 : 1)) * (this.wounded ? 0.6 : 1) * (1 - g.weather.mud * 0.3);
        if (waterLevel(this.pos.x, this.pos.z) > heightAt(this.pos.x, this.pos.z)) sp *= 0.45;
        this.pos.x += hx * sp * dt; this.pos.z += hz * sp * dt;
        this.phase += dt * (crawl ? 3.2 : sp * 2.4 / this.body.size);
        this.yaw = turn(this.yaw, Math.atan2(hx, hz), dt * 8);
        animateSoldier(this.rig, crawl ? 'crawl' : 'run', this.phase, Math.min(1, dt * 12));
      }
    } else {
      this.fight(dt);
    }
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    root.position.copy(this.pos);
    root.rotation.y = this.yaw;
  }

  /** At his spot: find a target, aim, fire, and now and then shift position. */
  fight(dt) {
    const g = this.game;
    this.scanT -= dt;
    if (this.scanT <= 0 || (this.target && !this.target.alive)) { this.scanT = 0.8 + Math.random() * 0.8; this.target = this.pickTarget(); }
    const pose = this.posture === 'prone' ? 'proneAim' : this.posture === 'kneel' ? 'kneel' : 'aim';
    if (this.target) {
      const t = this.target.pos;
      this.yaw = turn(this.yaw, Math.atan2(t.x - this.pos.x, t.z - this.pos.z), dt * 4);
    } else this.yaw = turn(this.yaw, Math.PI + Math.sin(g.time * 0.15 + this.spot.x) * 0.4, dt);
    animateSoldier(this.rig, pose, this.phase, Math.min(1, dt * 8));
    // Bolt action: one aimed round every couple of seconds; pinned men fire less and wilder.
    this.fireT -= dt * (this.suppress > 1.5 ? 0.4 : 1);
    if (this.fireT <= 0 && this.target) {
      this.fireT = 2.2 + Math.random() * 2.2 - this.crew.skill * 0.6;
      this.shoot();
    }
    this.relocT -= dt;
    if (this.relocT <= 0) this.relocate();
  }

  pickTarget() {
    const g = this.game;
    const range = (35 + 95 * g.weather.visibility) * (0.8 + this.crew.skill * 0.3);
    let best = null, bs = 0;
    for (const e of g.enemies) {
      if (!e.alive || e.isMedic || e.state === 'dragged') continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      // Out in front of the line, or paratroopers in our rear (he turns round for those).
      if (d > range || (dz > -2 && !e.landed && e.state !== 'para')) continue;
      let s = 100 / (d + 8) * (e.weapon === 'flamer' ? 2 : 1) * (e.officer ? 1.5 : 1) * (e.prone ? 0.6 : 1);
      if (e.runTarget && e.runTarget === this) s *= 2.5; // the man shooting at him
      if (this.target === e) s *= 1.3;
      s *= 0.7 + Math.random() * 0.6;
      if (s > bs) { bs = s; best = e; }
    }
    return best;
  }

  shoot() {
    const g = this.game, e = this.target;
    this.rig.root.updateMatrixWorld(true);
    this.rig.muzzle.getWorldPosition(_v);
    const origin = _v.clone();
    e.rig.parts.torso.getWorldPosition(_d);
    _d.addScaledVector(e.vel, origin.distanceTo(_d) / 740).sub(origin).normalize();
    const spread = 0.008 + (1 - this.crew.skill) * 0.022 + (1 - g.weather.visibility) * 0.014 + Math.min(1, this.suppress) * 0.012
      + (this.posture === 'stand' ? 0.006 : this.posture === 'prone' ? -0.002 : 0) + (this.wounded ? 0.01 : 0);
    _d.x += (Math.random() - 0.5) * spread * 2; _d.y += (Math.random() - 0.5) * spread * 2; _d.z += (Math.random() - 0.5) * spread * 2;
    _d.normalize();
    g.particles.fire.spawn(origin, { x: _d.x * 2, y: _d.y * 2, z: _d.z * 2 }, 0.1, 0xffd27a, 0.06);
    g.particles.muzzleSmoke(origin, _d);
    const pd = this.pos.distanceTo(g.playerPos);
    g.audio.rifle(pd, g.panOf(this.pos));
    const hit = g.traceBullet(origin, _d);
    g.resolveHit(hit, _d.clone(), origin, this);
    g.suppressNear(origin, _d, hit ? hit.distance : 200, 0.35, 2);
    this.flashT = 1.2;
    this.shots = (this.shots || 0) + 1;
  }

  /** Move to another spot along the line: sprint, or crawl when the fire is heavy. */
  relocate(forceCrawl = false) {
    this.spot = pickSpot(this.pos.x);
    const d = this.spot.distanceTo(this.pos);
    const crawl = forceCrawl || (d < 12 && (this.suppress > 0.6 || this.posture === 'prone' || Math.random() < 0.35));
    if (crawl && d > 12) this.spot.lerpVectors(this.pos, this.spot, 10 / d).setY(heightAt(this.spot.x, this.spot.z));
    this.state = crawl ? 'crawl' : 'move';
    this.target = null;
  }

  goDown(t) {
    if (this.state === 'down') { this.downT = Math.max(this.downT, t); return; }
    this.resume = this.state; this.state = 'down'; this.downT = t;
  }

  /** Hit by a rifle or SMG round fired from `from`. */
  shot(from) {
    if (!this.alive) return;
    const g = this.game;
    const dir = new THREE.Vector3(this.pos.x - from.x, 0, this.pos.z - from.z).normalize();
    g.particles.blood(new THREE.Vector3(this.pos.x, this.pos.y + (this.posture === 'prone' ? 0.3 : 1.0), this.pos.z), dir);
    const pd = this.pos.distanceTo(g.playerPos);
    this.hp -= 40 + Math.random() * 40;
    // Wounded, he yells it; killed outright, only a cry.
    const yelled = this.hp > 0 && g.audio.shoutHit(pd, g.panOf(this.pos), this.hp < 35);
    if (!yelled && pd < 60) {
      const v = Math.max(0.2, 1 - pd / 60), pan = g.panOf(this.pos), pitch = 0.9 + Math.random() * 0.15;
      if (!g.audio.yell(v, pan, pitch, pd)) g.audio.pain(v, pan, pitch);
    }
    if (this.hp <= 0) { this.die(dir.multiplyScalar(3).setY(1), 'was shot'); return; }
    this.wounded = true;
    g.radio.voCue('man_hit');
    this.goDown(1 + Math.random());
    this.posture = 'prone';
  }

  /** A round cracks past or kicks dirt up beside him. */
  nearMiss() {
    if (!this.alive) return;
    const g = this.game;
    g.particles.dirt(new THREE.Vector3(this.pos.x + (Math.random() - 0.5) * 1.6, this.pos.y + 0.05, this.pos.z - 0.4 - Math.random()));
    this.suppress += 0.7;
    if (Math.random() < 0.3) this.goDown(0.5 + Math.random() * 0.9);
    // Too hot here: crawl off to somewhere else.
    if (this.suppress > 2 && this.state === 'fire' && Math.random() < 0.3) this.relocate(true);
  }

  blast(center, power) {
    if (!this.alive) return;
    const v = new THREE.Vector3(this.pos.x - center.x, 0, this.pos.z - center.z).normalize().multiplyScalar(power * 0.6);
    v.y = power * 0.5;
    this.die(v, 'was killed by a shell');
  }

  shaken() { if (this.alive) { this.suppress += 1.5; this.goDown(0.8 + Math.random() * 1.4); } }

  die(vel, how) {
    const g = this.game;
    this.alive = false; this.done = true;
    g.ragdolls.push(new Ragdoll(this.rig, g.world, g.scene, g.bodyMat, vel));
    this.rig.root.removeFromParent();
    releaseName(this.crew.name);
    g.notify(`Rifleman ${this.crew.name} ${how}`, 'bad');
    g.ourLoss(this.pos);
  }

  dispose() {
    this.alive = false; this.done = true;
    releaseName(this.crew.name);
    this.rig.root.removeFromParent();
  }
}

function turn(a, b, k) {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + d * Math.min(1, k);
}

/** How many riflemen hold the line for this wave. */
export const squadSize = (wave) => Math.min(8, 4 + Math.floor(wave / 2));
