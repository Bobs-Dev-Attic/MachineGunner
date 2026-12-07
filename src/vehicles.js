import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { heightAt, waterLevel, craters } from './terrain.js';
import { GROUP } from './soldier.js';

// Enemy vehicles. Local +Z is forward for every model (the same as soldiers).
//   Jeep:  fast, carries a driver, a gunner on a pintle MG and passengers who dismount.
//   Tank:  slow, MG bullets glance off; the driver's visor is the weak spot. Artillery wrecks it.
//   Plane: strafing runs along a nest, sometimes with a bomb. Can be shot down.

const lam = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const clamp = THREE.MathUtils.clamp;

/** The shell hole whose bowl (x, z) lies in, if any: the soft churned bottom that bogs vehicles. */
export function craterAt(x, z) {
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i], dx = x - c.x, dz = z - c.z;
    if (dx * dx + dz * dz < c.r * c.r * 0.5) return c;
  }
  return null;
}

function box(w, h, d, mat, x, y, z, parent, part, owner) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  if (part) { m.userData.vehicle = owner; m.userData.vpart = part; owner.hitMeshes.push(m); }
  return m;
}
function cyl(rt, rb, h, seg, mat, x, y, z, parent, part, owner) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  parent.add(m);
  if (part) { m.userData.vehicle = owner; m.userData.vpart = part; owner.hitMeshes.push(m); }
  return m;
}

/** Shared bits: terrain following, sound, burning wreck physics. */
class GroundVehicle {
  constructor(game, kind, x, z, target) {
    this.game = game; this.kind = kind; this.target = target;
    this.alive = true; this.done = false; this.wreck = null;
    this.hitMeshes = []; this.mats = [];
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.pos = new THREE.Vector3(x, heightAt(x, z), z);
    this.vel = new THREE.Vector3();
    this.heading = 0; this.speed = 0;
    this.engine = game.audio.engine(kind);
    game.scene.add(this.group);
  }
  mat(color) { const m = lam(color); this.mats.push(m); return m; }

  /** Sit the hull on the ground: pitch and roll from the slope under it. */
  follow(len, wid) {
    const h = this.heading, fx = Math.sin(h), fz = Math.cos(h);
    const p = this.pos;
    const hf = heightAt(p.x + fx * len, p.z + fz * len), hb = heightAt(p.x - fx * len, p.z - fz * len);
    const hl = heightAt(p.x + fz * wid, p.z - fx * wid), hr = heightAt(p.x - fz * wid, p.z + fx * wid);
    p.y = (hf + hb + hl + hr) / 4;
    this.group.position.copy(p);
    this.group.rotation.set(-Math.atan2(hf - hb, len * 2), h, Math.atan2(hl - hr, wid * 2));
  }

  sound(base, rev = 0) {
    const g = this.game;
    const d = this.pos.distanceTo(g.playerPos);
    const v = Math.pow(clamp(1 - d / 170, 0, 1), 1.4);
    this.engine.set(v * base, g.panOf(this.pos), 0.75 + this.speed / 12 + rev);
  }

  /** Burn out: darken, flip with a physics body, leave the hull as cover that stops bullets. */
  makeWreck(half, mass, launch) {
    const g = this.game;
    for (const m of this.mats) m.color.multiplyScalar(0.3);
    this.engine.stop();
    this.group.updateMatrixWorld(true);
    const body = new CANNON.Body({
      mass, shape: new CANNON.Box(new CANNON.Vec3(half.x, half.y, half.z)),
      position: new CANNON.Vec3(this.group.position.x, this.group.position.y + half.y + 0.1, this.group.position.z),
      quaternion: new CANNON.Quaternion().setFromEuler(this.group.rotation.x, this.group.rotation.y, this.group.rotation.z, 'YXZ'),
      collisionFilterGroup: GROUP.DEBRIS, collisionFilterMask: GROUP.GROUND | GROUP.RAGDOLL,
      linearDamping: 0.05, angularDamping: 0.3, allowSleep: true, sleepSpeedLimit: 0.3, sleepTimeLimit: 0.6,
    });
    body.velocity.set(this.vel.x + launch.x, launch.y, this.vel.z + launch.z);
    body.angularVelocity.set((Math.random() - 0.5) * launch.spin, (Math.random() - 0.5) * launch.spin * 0.5, (Math.random() - 0.5) * launch.spin);
    g.world.addBody(body);
    this.wreck = { body, t: 0, oy: half.y + 0.1 };
    for (const m of this.hitMeshes) { m.userData.vehicle = null; m.userData.metal = true; g.wreckProps.push(m); }
  }

  updateWreck(dt) {
    const w = this.wreck;
    if (!w.body) return;
    w.t += dt;
    const b = w.body;
    this.group.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    this.group.position.set(b.position.x, b.position.y, b.position.z).add(_v.set(0, -w.oy, 0).applyQuaternion(this.group.quaternion));
    if (w.t > 9 || (w.t > 1.5 && b.sleepState === CANNON.Body.SLEEPING)) { this.game.world.removeBody(b); w.body = null; }
  }

  dispose() {
    this.engine.stop();
    if (this.wreck && this.wreck.body) this.game.world.removeBody(this.wreck.body);
    this.game.scene.remove(this.group);
    if (this.turretBody) this.game.world.removeBody(this.turretBody);
    if (this.turretLoose) this.game.scene.remove(this.turretLoose);
  }
}

// ======================================================================== jeep
export class Jeep extends GroundVehicle {
  constructor(game, x, target) {
    super(game, 'jeep', x, -122, target);
    this.hp = 240; this.radius = 3.2;
    this.lane = (Math.random() - 0.5) * 16;
    this.stopDist = 38 + Math.random() * 14;
    this.weave = Math.random() * 6;
    this.maxSpeed = 9 + Math.random() * 3;
    this.crashT = 0; this.stopped = false; this.dismounted = false;
    this.stuck = false; this.stuckT = 0; this.stuckFor = 0; this.boggedOnce = false;
    this.pushers = []; this.waitT = 0; this.heaveT = 0;
    // Separate damage: the engine under the bonnet and the fuel at the back.
    this.engineHp = 70; this.fuelHp = 70; this.engineDead = false; this.leaking = false;
    this.burning = false; this.cookT = 0; this.smokeAcc = 0; this.dripAcc = 0; this.sputterT = 0;
    this.fireT = 2 + Math.random() * 2; this.burstN = 0; this.burstT = 0;
    const G = this.group;
    const body = this.mat(0x6b6a55), dark = this.mat(0x2b2a26), tire = lam(0x1a1a1a), seat = this.mat(0x4a3c2a);
    box(1.55, 0.5, 3.4, body, 0, 0.7, 0, G, 'body', this);              // tub
    box(1.45, 0.32, 1.0, body, 0, 0.98, 1.15, G, 'engine', this);       // bonnet
    box(1.5, 0.04, 0.05, dark, 0, 1.45, 0.62, G);                       // windscreen frame top
    for (const sx of [-0.72, 0.72]) box(0.05, 0.5, 0.05, dark, sx, 1.2, 0.62, G);
    box(0.5, 0.3, 0.45, seat, 0.35, 1.03, 0.1, G); box(0.5, 0.3, 0.45, seat, -0.35, 1.03, 0.1, G);
    box(1.3, 0.3, 0.5, seat, 0, 1.03, -0.85, G);
    cyl(0.33, 0.33, 0.18, 8, tire, 0, 1.05, -1.78, G).rotation.x = Math.PI / 2;  // spare wheel
    box(0.34, 0.46, 0.18, this.mat(0x4d5236), 0.55, 1.0, -1.8, G, 'fuel', this); // jerrycan on the tailgate
    this.wheels = [];
    for (const [wx, wz] of [[-0.82, 1.15], [0.82, 1.15], [-0.82, -1.1], [0.82, -1.1]]) {
      const w = cyl(0.36, 0.36, 0.24, 8, tire, wx, 0.36, wz, G, 'wheel', this);
      w.rotation.z = Math.PI / 2; this.wheels.push(w);
    }
    // Pintle MG on a post behind the front seats.
    cyl(0.04, 0.05, 0.75, 6, dark, 0, 1.4, -0.35, G);
    this.mg = new THREE.Group(); this.mg.position.set(0, 1.8, -0.35); G.add(this.mg);
    box(0.08, 0.1, 0.5, dark, 0, 0, 0.1, this.mg);
    box(0.035, 0.035, 0.5, dark, 0, 0.01, 0.55, this.mg);
    this.mgMuzzle = new THREE.Object3D(); this.mgMuzzle.position.set(0, 0.01, 0.82); this.mg.add(this.mgMuzzle);
    // Seats in vehicle-local space. `y` is the seat surface (sitters) or floor (standing gunner).
    this.seats = [
      { role: 'driver', x: 0.35, y: 0.95, z: 0.1, pose: 'sit', e: null },
      { role: 'passenger', x: -0.35, y: 0.95, z: 0.1, pose: 'sit', e: null },
      { role: 'gunner', x: 0, y: 0.75, z: -0.8, pose: 'aim', e: null },
      { role: 'passenger', x: -0.45, y: 0.95, z: -1.0, pose: 'sit', e: null },
    ];
    this.follow(1.4, 0.7);
  }

  rider(role) {
    const seat = this.seats.find((s) => s.role === role && s.e && s.e.alive && s.e.vehicle === this);
    return seat ? seat.e : null;
  }

  /** World transform of a seat, for the soldier sitting in it. */
  seatWorld(seat, out) {
    this.group.updateMatrixWorld();
    return out.set(seat.x, seat.y - (seat.pose === 'sit' ? 0.48 : 0), seat.z).applyMatrix4(this.group.matrixWorld);
  }

  update(dt) {
    if (this.wreck) { this.updateWreck(dt); return; }
    this.updateDamage(dt);
    if (!this.alive) return;
    const g = this.game, t = this.target;
    if (t.overrun) this.target = g.pickStation(this.pos);
    const driver = this.rider('driver');
    if (this.engineDead && !this.stopped) {
      // Engine gone: it rolls to a stop and the passengers get out.
      this.speed = Math.max(0, this.speed - dt * 4);
      this.stuck = false;
      if (this.speed < 0.3) { this.speed = 0; this.stopped = true; }
    } else if (!driver && !this.stopped && this.crashT <= 0) {
      // Driver hit: the jeep swerves off line and stalls.
      this.crashT = 1.4; this.swerve = (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.8);
    }
    if (this.crashT > 0) {
      this.crashT -= dt;
      this.heading += this.swerve * dt * clamp(this.speed / 6, 0, 1);
      this.speed = Math.max(0, this.speed - dt * 7);
      if (this.speed < 0.5) { this.crashT = 0; this.stopped = true; this.speed = 0; }
    } else if (!this.stopped && !this.engineDead) {
      const tx = this.target.pos.x + this.lane, tz = this.target.pos.z - this.stopDist;
      const dx = tx - this.pos.x, dz = tz - this.pos.z;
      const rem = Math.hypot(dx, dz);
      let want = Math.atan2(dx, dz) + Math.sin(g.time * 0.7 + this.weave) * 0.12 * clamp(rem / 30, 0, 1);
      let dh = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
      this.heading += clamp(dh, -dt * 1.2, dt * 1.2);
      const target = rem < 12 ? this.maxSpeed * rem / 12 : this.maxSpeed;
      this.speed += clamp(target - this.speed, -dt * 6, dt * 4);
      if (rem < 1.5 || this.pos.z > tz) { this.stopped = true; this.speed = 0; }
    }
    // Mud and water: a soaked field drags the jeep down; a stream or a muddy shell hole can bog it.
    const mud = g.weather.mud, depth = waterLevel(this.pos.x, this.pos.z) - heightAt(this.pos.x, this.pos.z);
    if (!this.stopped && !this.stuck && this.crashT <= 0) {
      this.speed = Math.min(this.speed, this.maxSpeed * (1 - mud * 0.45) * (depth > 0 ? 0.45 : 1));
      const hole = craterAt(this.pos.x, this.pos.z);
      const bog = (depth > 0.35 ? 0.45 : 0) + (mud > 0.4 ? (mud - 0.4) * 0.09 : 0) + (hole ? (hole.d > 1 ? 0.12 : 0.05) * (0.5 + mud * 2.5) : 0);
      if (this.speed > 2 && Math.random() < dt * bog) {
        this.stuck = true; this.stuckT = 0; this.stuckFor = 6 + Math.random() * 8;
        if (!this.boggedOnce) g.notify(depth > 0.35 ? 'Enemy jeep stuck in the stream' : hole ? 'Enemy jeep stuck in a shell crater' : 'Enemy jeep bogged down in the mud', 'good');
        this.boggedOnce = true;
      }
    }
    let spin = this.speed;
    if (this.stuck) {
      // Wheels spinning, engine screaming, mud flying: the passengers jump out to fight on foot.
      this.stuckT += dt;
      this.speed = Math.max(0, this.speed - dt * 10);
      spin = 14;
      this.group.rotation.z = Math.sin(g.time * 23) * 0.025;
      if (Math.random() < dt * 20) {
        const w = this.wheels[2 + ((Math.random() * 2) | 0)];
        w.getWorldPosition(_v);
        _v2.set(-Math.sin(this.heading) * 3, 2.5, -Math.cos(this.heading) * 3);
        if (depth > 0.2) g.particles.splash(_v, 0.6); else g.particles.mud(_v, _v2, 3);
      }
      if (this.stuckT > 1.8 && !this.dismounted) this.dismount(true);
      // A lighter load and some rocking may get it out; a deep quagmire keeps it. Men shoving at
      // the back get it out much sooner, even from a stream bed.
      const n = this.pushing();
      if (n) {
        this.heaveT += dt;
        if (this.stuckT > Math.max(4, this.stuckFor * 0.3) && Math.random() < dt * (0.12 + n * 0.2) * (1 - mud * 0.45) * (depth > 0.35 ? 0.5 : 1)) this.free();
      } else if (this.stuckT > this.stuckFor && depth < 0.35 && Math.random() < dt * (1 - mud) * 0.8) this.free();
    } else if (this.waitT > 0) {
      // Out of the hole: idle on firm ground while the pushers climb back aboard.
      this.waitT -= dt;
      this.speed = 0;
      if (!this.pushers.some((e) => e.alive && e.state === 'remount')) this.waitT = 0;
      if (this.waitT <= 0) this.releasePushers();
    }
    this.vel.set(Math.sin(this.heading) * this.speed, 0, Math.cos(this.heading) * this.speed);
    this.pos.addScaledVector(this.vel, dt);
    this.follow(1.4, 0.7);
    if (this.stuck) {
      this.group.position.y -= Math.min(0.25, this.stuckT * 0.05); // sinking in
      // Each shove lurches it forward and lifts the rear a little.
      const n = this.pushing();
      if (n) {
        const h = Math.max(0, Math.sin(this.heaveT * 2.4)) * Math.min(1, n / 2);
        this.group.position.x += Math.sin(this.heading) * h * 0.22;
        this.group.position.z += Math.cos(this.heading) * h * 0.22;
        this.group.position.y += h * 0.06;
        this.group.rotation.x += h * 0.05;
      }
    }
    if (this.stopped && !this.dismounted) this.dismount();
    for (const w of this.wheels) w.rotation.x += spin * dt / 0.36;
    // Bounce over rough ground.
    this.group.position.y += Math.abs(Math.sin(g.time * 13 + this.weave)) * 0.04 * clamp(this.speed / 8, 0, 1);
    this.sound(this.engineDead ? 0 : this.stuck ? 1.3 : this.speed > 0.2 ? 1 : this.waitT > 0 ? 0.6 : 0.45, this.stuck ? 0.5 + Math.sin(g.time * 3) * 0.15 : 0);

    // The gunner works the pintle MG once in range.
    const gunner = this.rider('gunner');
    if (gunner) {
      _v.copy(this.target.aimPos).sub(this.pos);
      const d = _v.length();
      const localYaw = Math.atan2(_v.x, _v.z) - this.heading;
      this.mg.rotation.y = Math.atan2(Math.sin(localYaw), Math.cos(localYaw));
      this.mg.rotation.x = -Math.atan2(_v.y - 1.8, Math.hypot(_v.x, _v.z));
      if (d < 95) {
        this.fireT -= dt;
        if (this.fireT <= 0 && this.burstN <= 0) { this.burstN = 5 + ((Math.random() * 5) | 0); this.fireT = 2 + Math.random() * 2; }
        if (this.burstN > 0 && (this.burstT -= dt) <= 0) {
          this.burstT = 0.09; this.burstN--;
          this.mgMuzzle.getWorldPosition(_v2);
          g.particles.fire.spawn(_v2, { x: 0, y: 0, z: 0 }, 0.14, 0xffd27a, 0.05);
          g.vehicleShot(this, _v2, this.target, (this.stopped ? 0.08 : 0.04) * gunner.pers.accuracy * (gunner.suppress > 1 ? 0.5 : 1), 6);
        }
      }
    }
  }

  /** Passengers jump out: to fight on foot, or (`push`) to get behind a stuck jeep and shove. */
  dismount(push = false) {
    this.dismounted = true;
    let side = 1;
    for (const s of this.seats) {
      if (s.role !== 'passenger' || !s.e || !s.e.alive || s.e.vehicle !== this) continue;
      const e = s.e;
      e.vehicle = null; e.seat = null;
      this.seatWorld(s, _v);
      const out = s.x < 0 ? -1 : 1;
      e.pos.set(_v.x + Math.cos(this.heading) * out * 1.1, 0, _v.z - Math.sin(this.heading) * out * 1.1);
      e.pos.y = heightAt(e.pos.x, e.pos.z);
      e.state = 'advance'; e.stateT = 0.5 + Math.random();
      if (push) {
        e.state = 'push'; e.pushJeep = this; e.pushSeat = s; e.pushSide = side; e.pushAt = false;
        this.pushers.push(e); side = -side;
      }
      this.game.startJump(e);
    }
    if (this.pushers.length && !this.game.pushTip) {
      this.game.pushTip = true; // once a battle
      this.game.notify('Jeep crew pushing it out of the mud', 'info');
    }
  }

  /** Pushers in place behind the jeep and shoving. */
  pushing() {
    let n = 0;
    for (const e of this.pushers) if (e.alive && e.state === 'push' && e.pushAt) n++;
    return n;
  }

  /** Where a pusher stands: behind the tailgate, left or right of centre. */
  pushSpot(side, out) {
    const h = this.heading, fx = Math.sin(h), fz = Math.cos(h);
    return out.set(this.pos.x - fx * 2.5 + fz * side * 0.42, 0, this.pos.z - fz * 2.5 - fx * side * 0.42);
  }

  free() {
    this.stuck = false; this.group.rotation.z = 0; this.heaveT = 0;
    // A last lurch out of the hole; the pushers go down in the muck or run to climb back aboard.
    const g = this.game;
    let waiting = false;
    for (const e of this.pushers) {
      if (!e.alive || e.state !== 'push') continue;
      if (Math.random() < 0.25 * (0.4 + g.weather.mud)) { e.state = 'fall'; e.stateT = 0.4; e.stumble = true; e.pushJeep = null; continue; }
      e.state = 'remount'; waiting = true;
    }
    if (waiting) { this.waitT = 7; this.speed = 0; }
    else this.releasePushers();
  }

  /** Anyone not back in his seat by now carries on on foot. */
  releasePushers() {
    for (const e of this.pushers) {
      if (e.alive && (e.state === 'push' || e.state === 'remount')) { e.state = 'advance'; e.stateT = 1; }
      e.pushJeep = null;
    }
    this.pushers = [];
    this.dismounted = !this.seats.some((s) => s.role === 'passenger' && s.e && s.e.alive && s.e.vehicle === this);
  }

  /** A pusher reached his seat again. */
  remount(e) {
    const s = e.pushSeat;
    if (!s || (s.e && s.e !== e && s.e.alive && s.e.vehicle === this)) { e.state = 'advance'; e.pushJeep = null; return; }
    s.e = e; e.vehicle = this; e.seat = s; e.state = 'ride'; e.pushJeep = null; e.jumpT = 0;
    this.pushers = this.pushers.filter((p) => p !== e);
    this.dismounted = false;
  }

  onBullet(part, point, dir, byPlayer) {
    const g = this.game;
    if (!this.alive) return;
    g.particles.spark(point);
    if (Math.random() < 0.2) g.audio.ricochet(point.distanceTo(g.playerPos), g.panOf(point));
    this.byPlayer = this.byPlayer || byPlayer;
    // Rounds into the back of the tub go through the fuel too.
    const rear = part === 'body' && this.group.worldToLocal(_v.copy(point)).z < -0.9;
    if (part === 'engine') this.damageEngine(8 + Math.random() * 4);
    if (part === 'fuel' || rear) this.damageFuel(part === 'fuel' ? 13 + Math.random() * 4 : 5 + Math.random() * 3, point);
    this.hp -= part === 'engine' ? 7 : part === 'wheel' ? 4 : part === 'fuel' ? 3 : 6;
    if (part === 'engine' && Math.random() < 0.3) g.particles.plume(point, 0.4, 0x444038);
    if (this.alive && this.hp <= 0) this.knockOut('riddled');
  }

  onBlast(center, radius, power) {
    const d = center.distanceTo(this.pos);
    if (d >= radius * 1.6) return;
    const k = power * (1 - d / (radius * 1.6));
    this.hp -= k * 32;
    if (this.hp <= 0) { this.destroy(false); return; }
    // A near miss can still wreck the engine or hole the tank.
    this.damageEngine(k * 4 * Math.random());
    this.damageFuel(k * 3 * Math.random(), this.pos);
  }

  /** Engine hits: steam and smoke, then a coughing engine that loses power, then it dies. */
  damageEngine(n) {
    if (this.engineDead || !this.alive) return;
    this.engineHp -= n;
    const g = this.game;
    if (this.engineHp <= 0) {
      this.engineDead = true;
      g.notify('Jeep engine knocked out', 'good');
      g.score += this.byPlayer ? 150 : 40;
      // Oil on the hot block: often the bonnet catches.
      if (Math.random() < 0.45) this.ignite(10 + Math.random() * 8);
    }
  }

  /** Fuel hits: the tank leaks, may catch fire, and with enough holes goes up. */
  damageFuel(n, point) {
    if (!this.alive || n <= 0) return;
    this.fuelHp -= n;
    const g = this.game;
    if (!this.leaking && this.fuelHp < 40) { this.leaking = true; g.notify('Jeep fuel tank holed: it is leaking', 'good'); }
    if (this.fuelHp <= 0) { this.destroy(this.byPlayer, 'fuel'); return; }
    // A hot round into leaking petrol can light it.
    if (this.leaking && !this.burning && Math.random() < 0.12) this.ignite(3 + Math.random() * 4);
  }

  /** On fire: the crew bail out and it cooks off after `t` seconds unless the fuel goes first. */
  ignite(t) {
    if (this.burning || !this.alive) return;
    this.burning = true; this.cookT = t;
    if (!this.engineDead) { this.engineDead = true; }
    this.bail();
    this.game.notify('Enemy jeep on fire', 'good');
  }

  /** Everyone gets out, driver and gunner too. */
  bail() {
    const g = this.game;
    this.dismount();
    this.stopped = true; this.stuck = false;
    this.releasePushers();
    for (const s of this.seats) {
      if (!s.e || !s.e.alive || s.e.vehicle !== this) continue;
      const e = s.e;
      e.vehicle = null; e.seat = null;
      this.seatWorld(s, _v);
      const out = s.x < 0 ? -1 : s.x > 0 ? 1 : Math.random() < 0.5 ? -1 : 1;
      e.pos.set(_v.x + Math.cos(this.heading) * out * 1.2, 0, _v.z - Math.sin(this.heading) * out * 1.2);
      e.pos.y = heightAt(e.pos.x, e.pos.z);
      e.state = 'advance'; e.stateT = 0.5 + Math.random();
      g.startJump(e);
    }
  }

  /** Bullets alone wrecked it: no big bang, it catches fire and burns until the fuel cooks off. */
  knockOut() {
    this.engineDead = true;
    this.ignite(4 + Math.random() * 5);
  }

  /** Smoke from a damaged engine, dripping or burning fuel, cook-off. Called every frame. */
  updateDamage(dt) {
    const g = this.game;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const eng = clamp(1 - this.engineHp / 70, 0, 1);
    if (eng > 0.35 || this.burning) {
      // Grey wisps, then a thick black column as the engine dies.
      this.smokeAcc += dt * (this.burning ? 9 : 2 + eng * 7);
      _v.set(this.pos.x + fx * 1.2, this.pos.y + 1.25, this.pos.z + fz * 1.2);
      while (this.smokeAcc >= 1) {
        this.smokeAcc--;
        const dark = eng > 0.65 || this.burning;
        g.particles.smoke.spawn(_v, { x: (Math.random() - 0.5) * 0.6 - this.vel.x * 0.3, y: 1.2 + Math.random() * 1.2, z: (Math.random() - 0.5) * 0.6 - this.vel.z * 0.3 },
          0.25 + eng * 0.35 + Math.random() * 0.15, dark ? (Math.random() < 0.5 ? 0x26231f : 0x34302b) : (Math.random() < 0.5 ? 0x8d8a84 : 0xa9a59d), 2.4 + eng * 2.5);
      }
      if (this.burning) g.particles.burn(_v, 0.9);
    }
    if (this.leaking) {
      // Petrol pouring from the back, catching light if it is burning.
      this.dripAcc += dt * 6;
      _v2.set(this.pos.x - fx * 1.75 + fz * 0.55, this.pos.y + 0.75, this.pos.z - fz * 1.75 - fx * 0.55);
      while (this.dripAcc >= 1) {
        this.dripAcc--;
        g.particles.debris.spawn(_v2, { x: (Math.random() - 0.5) * 0.3, y: -0.5, z: (Math.random() - 0.5) * 0.3 }, 0.03, 0x6e6450, 0.6);
      }
      if (this.burning) g.particles.burn(_v2.setY(this.pos.y + 0.1), 0.8);
    }
    // A sick engine coughs and loses power.
    if (!this.engineDead && eng > 0.6 && (this.sputterT -= dt) <= 0) {
      this.sputterT = 0.4 + Math.random() * 1.2;
      this.speed *= 0.75;
      _v.set(this.pos.x - fx * 1.9, this.pos.y + 0.45, this.pos.z - fz * 1.9);
      g.particles.smoke.spawn(_v, { x: -fx, y: 0.5, z: -fz }, 0.3, 0x1e1c1a, 1.5); // backfire puff
    }
    if (this.burning) {
      this.cookT -= dt;
      this.fuelHp -= dt * 4; // the fire works on the tank
      if (this.cookT <= 0 || this.fuelHp <= 0) this.destroy(this.byPlayer, 'fuel');
    }
  }

  destroy(byPlayer, how = 'blast') {
    if (!this.alive) return;
    this.alive = false;
    const g = this.game;
    const c = this.pos.clone(); c.y += 1;
    if (how === 'fuel') { this.fuelBlast(byPlayer); return; }
    g.particles.explosion(c, 1.3);
    // Fuel goes up and takes the crew with it.
    for (const s of this.seats) {
      if (s.e && s.e.alive && s.e.vehicle === this) g.killEnemy(s.e, { explosion: { center: c, power: 11 }, burning: Math.random() < 0.5 });
    }
    g.explode(c, 4.5, 10, null, false, true);
    this.makeWreck({ x: 0.78, y: 0.45, z: 1.7 }, 700, { x: (Math.random() - 0.5) * 3, y: 5 + Math.random() * 3, z: (Math.random() - 0.5) * 3, spin: 5 });
    g.addFire(new THREE.Vector3(), 35, 1.0, 'fire', this.group);
    g.vehicleDestroyed(this, byPlayer ? 600 : 150, 'JEEP DESTROYED');
  }

  /** The petrol goes up: a fireball from the back, a small blast wave, burning fuel all around. */
  fuelBlast(byPlayer) {
    const g = this.game;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const c = new THREE.Vector3(this.pos.x - fx * 1.4, this.pos.y + 0.9, this.pos.z - fz * 1.4);
    // Fireball: a rolling ball of flame climbing into black smoke.
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 5.5;
      g.particles.flame.spawn(c, { x: Math.cos(a) * sp, y: 2.5 + Math.random() * 6, z: Math.sin(a) * sp }, 0.35 + Math.random() * 0.45,
        Math.random() < 0.4 ? 0xffd060 : Math.random() < 0.6 ? 0xff8a2a : 0xff5418, 0.7 + Math.random() * 0.6);
    }
    for (let i = 0; i < 26; i++) {
      g.particles.smoke.spawn({ x: c.x + (Math.random() - 0.5) * 2, y: c.y + 1 + Math.random() * 3, z: c.z + (Math.random() - 0.5) * 2 },
        { x: (Math.random() - 0.5) * 2, y: 3 + Math.random() * 3, z: (Math.random() - 0.5) * 2 }, 0.9 + Math.random() * 0.9,
        Math.random() < 0.6 ? 0x1c1a18 : 0x2e2a26, 5 + Math.random() * 4);
    }
    // Anyone still aboard dies in it; the blast (smaller than a shell, but incendiary) does the rest.
    for (const s of this.seats) {
      if (s.e && s.e.alive && s.e.vehicle === this) g.killEnemy(s.e, { explosion: { center: c, power: 9 }, burning: true });
    }
    g.explode(c, 3.4, 8, null, true);
    // The jeep is flung up tail first.
    this.makeWreck({ x: 0.78, y: 0.45, z: 1.7 }, 700, { x: fx * 1.5 + (Math.random() - 0.5) * 2, y: 6 + Math.random() * 3, z: fz * 1.5 + (Math.random() - 0.5) * 2, spin: 6 });
    if (this.wreck) this.wreck.body.angularVelocity.set(-fz * 3 + (Math.random() - 0.5), (Math.random() - 0.5), fx * 3 + (Math.random() - 0.5));
    g.addFire(new THREE.Vector3(), 45, 1.2, 'fire', this.group);
    // Burning petrol splashed round the wreck.
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 3;
      const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      if (waterLevel(x, z) < heightAt(x, z)) g.addFire(new THREE.Vector3(x, heightAt(x, z), z), 8 + Math.random() * 10, 0.5 + Math.random() * 0.4);
    }
    g.vehicleDestroyed(this, byPlayer ? 650 : 150, 'FUEL TANK EXPLODED');
  }
}

// ======================================================================== tank
export class Tank extends GroundVehicle {
  constructor(game, x, target) {
    super(game, 'tank', x, -135, target);
    this.hp = 480; this.radius = 4.3;
    this.standoff = 55 + Math.random() * 12;
    this.lane = (Math.random() - 0.5) * 20;
    this.fireT = 7 + Math.random() * 3; this.coaxT = 4; this.coaxN = 0; this.coaxShotT = 0;
    this.shots = 0; this.shotTarget = null; this.recoil = 0; this.withdrawing = false;
    this.stuck = false; this.stuckT = 0; this.stuckFor = 0; this.stuckDeep = 0; this.stuckDir = 1; this.boggedOnce = false;
    const G = this.group;
    const hull = this.mat(0x4f5246), dark = lam(0x222220), track = lam(0x2b2a27), wheel = lam(0x353531);
    box(2.6, 0.95, 5.4, hull, 0, 1.0, 0, G, 'hull', this);
    const glacis = box(2.6, 0.5, 1.2, hull, 0, 1.18, 2.75, G, 'hull', this); glacis.rotation.x = 0.55;
    box(2.6, 0.3, 0.8, hull, 0, 1.35, -2.6, G, 'hull', this);
    // Driver's visor: a narrow slit in the front plate, the one place a bullet gets in.
    box(0.55, 0.16, 0.12, dark, 0.6, 1.45, 2.45, G, 'visor', this).rotation.x = 0.55;
    this.wheels = [];
    for (const side of [-1, 1]) {
      box(0.62, 0.85, 5.8, track, side * 1.55, 0.48, 0, G, 'track', this);
      for (let i = 0; i < 5; i++) {
        const w = cyl(0.33, 0.33, 0.12, 7, wheel, side * 1.89, 0.42, -2.1 + i * 1.05, G);
        w.rotation.z = Math.PI / 2; this.wheels.push(w);
      }
    }
    this.turret = new THREE.Group(); this.turret.position.set(0, 1.5, -0.25); G.add(this.turret);
    box(1.9, 0.75, 2.4, hull, 0, 0.37, 0, this.turret, 'turret', this);
    box(1.0, 0.55, 0.4, hull, 0, 0.38, 1.3, this.turret, 'turret', this);
    cyl(0.32, 0.36, 0.35, 7, hull, 0.45, 0.9, -0.4, this.turret, 'turret', this);
    this.barrel = new THREE.Group(); this.barrel.position.set(0, 0.4, 1.4); this.turret.add(this.barrel);
    const tube = cyl(0.08, 0.1, 3.2, 7, dark, 0, 0, 1.6, this.barrel, 'turret', this); tube.rotation.x = Math.PI / 2;
    const brake = cyl(0.13, 0.13, 0.3, 7, dark, 0, 0, 3.15, this.barrel); brake.rotation.x = Math.PI / 2;
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0, 3.4); this.barrel.add(this.muzzle);
    this.coax = new THREE.Object3D(); this.coax.position.set(0.32, 0.35, 1.55); this.turret.add(this.coax);
    this.exhaust = new THREE.Object3D(); this.exhaust.position.set(0.8, 1.5, -2.9); G.add(this.exhaust);
    this.follow(2.4, 1.3);
  }

  update(dt) {
    if (this.wreck) {
      this.updateWreck(dt);
      if (this.turretBody) {
        const b = this.turretBody;
        this.turretLoose.position.set(b.position.x, b.position.y, b.position.z);
        this.turretLoose.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        this.turretT += dt;
        if (this.turretT > 8 || (this.turretT > 1.5 && b.sleepState === CANNON.Body.SLEEPING)) { this.game.world.removeBody(b); this.turretBody = null; }
      }
      return;
    }
    const g = this.game;
    if (this.target.overrun || !g.stations.includes(this.target)) this.target = g.pickStation(this.pos);
    const tp = this.target.pos;
    const dist = Math.hypot(tp.x - this.pos.x, tp.z - this.pos.z);
    let want = this.heading, target = 0;
    if (this.withdrawing) {
      // Reverse out of range, then away.
      want = Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z);
      target = -2.6;
      if (this.pos.z < -140) { this.done = true; this.alive = false; this.dispose(); return; }
    } else if (dist > this.standoff) {
      want = Math.atan2(tp.x + this.lane - this.pos.x, tp.z - this.standoff * 0.9 - this.pos.z);
      target = 2.4;
    }
    // Mud, streams and shell holes. Thirty tons on soaked ground sink in: a tank that noses into a
    // crater or a brook bed on a wet day can throw a track's grip and sit there, churning.
    const mud = g.weather.mud, depth = waterLevel(this.pos.x, this.pos.z) - heightAt(this.pos.x, this.pos.z);
    const hole = craterAt(this.pos.x, this.pos.z);
    if (!this.stuck) {
      const dh = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
      this.heading += clamp(dh, -dt * 0.35, dt * 0.35);
      const drag = (1 - mud * 0.35) * (hole ? 0.6 : 1) * (depth > 0 ? 0.55 : 1);
      this.speed += clamp(target * drag - this.speed, -dt * 1.5, dt * 1.0); // tracks churn slowly through mud
      const bog = (hole ? (hole.d > 1 ? 0.1 : 0.05) * (0.15 + mud * 2.2) + (hole.pond ? 0.12 : 0) : 0)
        + (depth > 0.3 ? 0.18 + mud * 0.2 : 0) + (mud > 0.55 ? (mud - 0.55) * 0.04 : 0);
      if (Math.abs(this.speed) > 0.8 && Math.random() < dt * bog) {
        this.stuck = true; this.stuckT = 0;
        this.stuckDeep = depth > 0.3 || (hole && hole.pond) ? 1 : hole ? 0.6 : 0.3;
        this.stuckFor = 12 + Math.random() * 14 + this.stuckDeep * 10;
        this.stuckDir = Math.sign(this.speed) || 1;
        if (!this.boggedOnce) {
          g.notify(depth > 0.3 ? 'Enemy tank stuck in the stream' : hole ? 'Enemy tank stuck in a shell crater' : 'Enemy tank bogged down in the mud', 'good');
          if (!this.withdrawing && !g.boggedTip) { g.boggedTip = true; g.notify('A bogged tank is a sitting duck: call in artillery', 'info'); }
        }
        this.boggedOnce = true;
      }
    }
    let spin = this.speed;
    if (this.stuck) {
      // Tracks thrashing, engine roaring, a rooster tail of mud: the hull rocks but does not move.
      // The turret is still live, so a stuck tank is a sitting duck that bites back.
      this.stuckT += dt;
      this.speed = Math.max(0, Math.abs(this.speed) - dt * 4) * this.stuckDir;
      spin = 6 * this.stuckDir * (0.7 + 0.3 * Math.sin(g.time * 1.7));
      if (Math.random() < dt * 14) {
        const w = this.wheels[(Math.random() * this.wheels.length) | 0];
        w.getWorldPosition(_v);
        _v2.set(-Math.sin(this.heading) * 4 * this.stuckDir, 3, -Math.cos(this.heading) * 4 * this.stuckDir);
        if (depth > 0.2) g.particles.splash(_v, 0.8); else g.particles.mud(_v, _v2, 4);
      }
      // Rocking back and forth and a lull in the mud may give the tracks a bite again.
      const chance = (1 - mud * 0.7) * (1 - this.stuckDeep * 0.6) * 0.35;
      if (this.stuckT > this.stuckFor && Math.random() < dt * chance) {
        this.stuck = false; this.speed = -0.6 * this.stuckDir; this.heading += (Math.random() - 0.5) * 0.6;
        g.notify('The bogged tank has broken free', 'warn');
      }
    }
    this.vel.set(Math.sin(this.heading) * this.speed, 0, Math.cos(this.heading) * this.speed);
    this.pos.addScaledVector(this.vel, dt);
    this.follow(2.4, 1.3);
    if (this.stuck) {
      this.group.position.y -= Math.min(0.45, 0.12 + this.stuckT * 0.04) * (0.5 + this.stuckDeep * 0.5); // settling in
      this.group.rotation.x += Math.sin(g.time * 2.3) * 0.02 - 0.03 * this.stuckDir;
      this.group.rotation.z += Math.sin(g.time * 17) * 0.008;
    }
    if (!this.stuck && mud > 0.3 && Math.abs(this.speed) > 0.5 && Math.random() < dt * 6 * mud) {
      const w = this.wheels[(Math.random() * this.wheels.length) | 0];
      w.getWorldPosition(_v);
      g.particles.mud(_v, _v2.set(-Math.sin(this.heading) * 2, 1.5, -Math.cos(this.heading) * 2), 2);
    }
    for (const w of this.wheels) w.rotation.x += spin * dt / 0.33;
    this.group.position.y += Math.sin(g.time * 9) * 0.015 * Math.abs(this.speed) / 2.4;
    if (Math.random() < dt * (3 + Math.abs(this.speed) + (this.stuck ? 8 : 0))) {
      this.exhaust.getWorldPosition(_v);
      const k = this.stuck ? 1.8 : 1;
      g.particles.smoke.spawn(_v, { x: (Math.random() - 0.5) * 0.4, y: 1.2 * k, z: -0.5 }, 0.25 * k, this.stuck ? 0x2a2826 : 0x3a3835, 2.5 * k);
    }
    this.sound(this.stuck ? 1.35 : 1, this.stuck ? 0.35 + Math.sin(g.time * 2.3) * 0.12 : 0);

    // Turret tracks the nest it is shelling.
    _v.copy(this.target.aimPos).sub(this.pos);
    let ly = Math.atan2(_v.x, _v.z) - this.heading;
    ly = Math.atan2(Math.sin(ly), Math.cos(ly));
    const ty = this.turret.rotation.y;
    let td = Math.atan2(Math.sin(ly - ty), Math.cos(ly - ty));
    this.turret.rotation.y = ty + clamp(td, -dt * 0.5, dt * 0.5);
    const aimed = Math.abs(td) < 0.03;
    this.barrel.rotation.x = -Math.atan2(_v.y - 1.9, Math.hypot(_v.x, _v.z)) - 0.02;
    this.recoil = Math.max(0, this.recoil - dt * 1.5);
    this.barrel.position.z = 1.4 - this.recoil * 0.5;
    if (this.withdrawing) return;

    if (dist < (this.stuck ? 150 : 120) && aimed) {
      this.fireT -= dt;
      if (this.fireT <= 0) { this.fireT = 7 + Math.random() * 3; this.fireMain(); }
      // Coaxial MG bursts between main-gun rounds.
      this.coaxT -= dt;
      if (this.coaxT <= 0 && this.coaxN <= 0) { this.coaxN = 6 + ((Math.random() * 6) | 0); this.coaxT = 3 + Math.random() * 3; }
      if (this.coaxN > 0 && (this.coaxShotT -= dt) <= 0) {
        this.coaxShotT = 0.08; this.coaxN--;
        this.coax.getWorldPosition(_v2);
        g.vehicleShot(this, _v2, this.target, 0.06, 6);
      }
    }
  }

  fireMain() {
    const g = this.game;
    this.muzzle.getWorldPosition(_v);
    this.muzzle.getWorldQuaternion(_q);
    _v2.set(0, 0, 1).applyQuaternion(_q);
    g.particles.explosion(_v, 0.35);
    for (let i = 0; i < 10; i++) {
      g.particles.smoke.spawn(_v, { x: _v2.x * 6 + (Math.random() - 0.5) * 3, y: 1 + Math.random(), z: _v2.z * 6 + (Math.random() - 0.5) * 3 },
        0.6 + Math.random() * 0.5, 0xb0aaa0, 2.5 + Math.random() * 2);
    }
    this.recoil = 1;
    const d = this.pos.distanceTo(g.playerPos);
    g.audio.cannon(d, g.panOf(this.pos));
    g.boomLight.position.copy(_v); g.boomLight.intensity = 30;
    // Bracketing fire: the first rounds land wide, then walk onto the nest.
    if (this.shotTarget !== this.target) { this.shotTarget = this.target; this.shots = 0; }
    const err = Math.max(0.9, 16 * Math.pow(0.55, this.shots++)) * (0.6 + Math.random() * 0.6);
    const a = Math.random() * Math.PI * 2;
    const p = new THREE.Vector3(this.target.pos.x + Math.cos(a) * err, 0, this.target.pos.z + Math.sin(a) * err * 0.7 - (this.shots === 1 ? 6 : 0));
    const flight = this.pos.distanceTo(this.target.pos) / 420;
    g.shells.push({ pos: p, t: flight, r: 5, p: 10 });
    if (this.target.isPlayer && this.shots > 1) setTimeout(() => g.audio.shellIncoming(), Math.max(0, flight * 1000 - 400));
  }

  withdraw() {
    if (this.withdrawing || !this.alive) return;
    this.withdrawing = true;
    this.game.notify('Enemy armour is pulling back', 'good');
  }

  onBullet(part, point, dir, byPlayer) {
    const g = this.game;
    if (part === 'visor') {
      this.hp -= 40;
      g.particles.spark(point); g.particles.blood(point, dir);
      if (byPlayer) { g.hud.popup('VISOR HIT'); g.audio.hitMarker(); g.hud.hitMarker(this.hp <= 0); }
      if (this.hp <= 0) this.destroy(byPlayer);
      return;
    }
    // Everything else glances off the armour.
    g.particles.spark(point); g.particles.spark(point);
    this.hp -= 0.3;
    if (Math.random() < 0.5) {
      // Ricochet tracer flies off at a skewed angle.
      _v.copy(dir).multiplyScalar(-0.4).add(_v2.set((Math.random() - 0.5) * 2, Math.random() * 1.2, (Math.random() - 0.5) * 2)).normalize();
      if (Math.random() < 0.3) g.spawnTracer(point, _v2.copy(point).addScaledVector(_v, 25));
    }
    if (Math.random() < 0.35) g.audio.ricochet(point.distanceTo(g.playerPos), g.panOf(point));
    if (this.hp <= 0) this.destroy(byPlayer);
  }

  onBlast(center, radius, power) {
    const d = center.distanceTo(this.pos);
    if (d < radius * 1.6) {
      this.hp -= power * 42 * (1 - d / (radius * 1.6));
      if (this.hp <= 0) this.destroy(false);
    }
  }

  destroy(byPlayer) {
    if (!this.alive) return;
    this.alive = false;
    const g = this.game;
    const c = this.pos.clone(); c.y += 1.5;
    g.particles.explosion(c, 2);
    g.explode(c, 6, 13, null, false, true);
    // Ammunition cooks off: the turret is blown clean off.
    this.turret.updateMatrixWorld(true);
    g.scene.attach(this.turret);
    this.turretLoose = this.turret; this.turretT = 0;
    const tb = new CANNON.Body({
      mass: 1500, shape: new CANNON.Box(new CANNON.Vec3(0.95, 0.4, 1.2)),
      position: new CANNON.Vec3(this.turret.position.x, this.turret.position.y + 0.4, this.turret.position.z),
      quaternion: new CANNON.Quaternion(this.turret.quaternion.x, this.turret.quaternion.y, this.turret.quaternion.z, this.turret.quaternion.w),
      collisionFilterGroup: GROUP.DEBRIS, collisionFilterMask: GROUP.GROUND | GROUP.RAGDOLL, angularDamping: 0.2,
    });
    tb.velocity.set((Math.random() - 0.5) * 4, 11 + Math.random() * 4, (Math.random() - 0.5) * 4);
    tb.angularVelocity.set((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 5);
    g.world.addBody(tb);
    this.turretBody = tb;
    this.makeWreck({ x: 1.4, y: 0.7, z: 2.8 }, 20000, { x: 0, y: 1.5, z: 0, spin: 0.3 });
    g.addFire(this.pos.clone().setY(this.pos.y + 1.6), 150, 1.6);
    g.vehicleDestroyed(this, byPlayer ? 1500 : 400, 'TANK DESTROYED');
  }
}

// ======================================================================== plane
export class Plane {
  constructor(game, target, bomb) {
    this.game = game; this.kind = 'plane'; this.target = target; this.bomb = bomb;
    this.alive = true; this.done = false; this.falling = false;
    this.hp = 90; this.radius = 6.5;
    this.hitMeshes = [];
    const side = (Math.random() - 0.5) * 50;
    this.pos = new THREE.Vector3(target.pos.x + side, 60, -330);
    this.vel = new THREE.Vector3(0, 0, 62);
    this.strafeX = (Math.random() - 0.5) * 3;
    this.gunT = 0; this.gunSnd = 0; this.bombDropped = false; this.roll = 0; this.smokeT = 0; this.hitT = new Map();
    const G = this.group = new THREE.Group();
    G.rotation.order = 'YXZ';
    const skin = lam(0x5e6653), belly = lam(0x8c938a), dark = lam(0x262624);
    const fus = cyl(0.42, 0.6, 7.2, 7, skin, 0, 0, 0, G, 'body', this); fus.rotation.x = Math.PI / 2;
    cyl(0.62, 0.62, 0.9, 8, dark, 0, 0, 3.9, G, 'engine', this).rotation.x = Math.PI / 2;
    box(10.5, 0.14, 1.7, skin, 0, -0.25, 0.9, G, 'wing', this);
    box(9.5, 0.06, 1.5, belly, 0, -0.33, 0.9, G);
    box(3.4, 0.1, 0.9, skin, 0, 0.1, -3.2, G, 'wing', this);
    box(0.1, 1.2, 1.0, skin, 0, 0.65, -3.3, G, 'wing', this);
    box(0.6, 0.45, 1.3, dark, 0, 0.55, 0.6, G);  // canopy
    this.prop = new THREE.Group(); this.prop.position.set(0, 0, 4.4); G.add(this.prop);
    for (let i = 0; i < 3; i++) { const b = box(0.12, 1.5, 0.05, dark, 0, 0, 0, this.prop); b.rotation.z = (i / 3) * Math.PI * 2; b.geometry.translate(0, 0.75, 0); }
    this.guns = [new THREE.Object3D(), new THREE.Object3D()];
    this.guns[0].position.set(-2.4, -0.25, 1.6); this.guns[1].position.set(2.4, -0.25, 1.6);
    this.guns.forEach((o) => G.add(o));
    this.engine = game.audio.engine('plane');
    game.scene.add(G);
  }

  update(dt) {
    const g = this.game, p = this.pos, v = this.vel;
    const tz = this.target.pos.z, tx = this.target.pos.x + this.strafeX;
    if (!this.falling) {
      // Cruise in, dive onto the nest, strafe, then climb away over our lines.
      let wantY;
      if (p.z < tz - 170) wantY = 60;
      else if (p.z < tz - 80) wantY = THREE.MathUtils.lerp(60, 13, (p.z - (tz - 170)) / 90);
      else if (p.z < tz + 5) wantY = 13;
      else wantY = 13 + (p.z - tz - 5) * 0.5;
      v.y = clamp((wantY - p.y) * 1.6, -26, 22);
      v.x = p.z < tz - 30 ? clamp((tx - p.x) * 0.6, -10, 10) : v.x * 0.98;
      v.z = 62;
      this.roll = -v.x * 0.06 + Math.sin(g.time * 1.3) * 0.04;
      // Wing guns: impacts walk along the ground ahead of the plane, across the nest.
      const head = p.z + 42;
      if (head > tz - 48 && head < tz + 10) {
        this.gunT += dt * 32;
        while (this.gunT >= 1) {
          this.gunT--;
          const gi = Math.random() < 0.5 ? 0 : 1;
          const ix = p.x + (gi ? 1.3 : -1.3) + (Math.random() - 0.5) * 1.6, iz = head + (Math.random() - 0.5) * 4;
          const ip = new THREE.Vector3(ix, heightAt(ix, iz) + 0.05, iz);
          g.particles.dirt(ip);
          if (Math.random() < 0.15) { this.guns[gi].getWorldPosition(_v); g.spawnTracer(_v, ip); }
          for (const st of g.stations) {
            if (Math.hypot(st.pos.x - ix, st.pos.z - iz) < 2.4) {
              const last = this.hitT.get(st) || 0;
              if (g.time - last > 0.12) { this.hitT.set(st, g.time); g.hitStation(st, 6); }
            }
          }
        }
        this.gunSnd -= dt;
        if (this.gunSnd <= 0) { this.gunSnd = 0.13; g.audio.planeGuns(p.distanceTo(g.playerPos), g.panOf(p)); }
      }
      // Bomb release: thrown forward, timed to land on the nest.
      if (this.bomb && !this.bombDropped) {
        const fall = Math.sqrt(2 * Math.max(1, p.y - heightAt(p.x, p.z)) / 9.8);
        if (p.z + v.z * fall >= tz - 2 + (Math.random() - 0.5) * 6) {
          this.bombDropped = true;
          g.dropBomb(p.clone().add(_v.set(0, -0.7, 0.5)), v.clone());
        }
      }
      if (p.z > 280) { this.done = true; this.dispose(); return; }
    } else {
      // Shot down: trailing smoke and fire, rolling into the ground.
      v.y -= 9.8 * dt;
      this.roll += dt * this.rollRate;
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.03;
        g.particles.smoke.spawn(p, { x: 0, y: 0.5, z: 0 }, 0.7 + Math.random() * 0.4, Math.random() < 0.5 ? 0x2a2725 : 0x3d3936, 4 + Math.random() * 2);
        g.particles.fire.spawn(p, { x: (Math.random() - 0.5) * 2, y: 0, z: (Math.random() - 0.5) * 2 }, 0.5, 0xff8a2a, 0.3);
      }
      if (p.y < heightAt(p.x, p.z) + 0.6 || p.z > 280) {
        this.done = true;
        if (p.z < 280) {
          p.y = heightAt(p.x, p.z);
          g.particles.explosion(p, 1.7);
          g.explode(p.clone(), 6, 11, null, false, true);
          g.addFire(p.clone(), 50, 1.4);
        }
        this.dispose();
        return;
      }
    }
    p.addScaledVector(v, dt);
    const horiz = Math.hypot(v.x, v.z);
    this.group.position.copy(p);
    this.group.rotation.set(-Math.atan2(v.y, horiz), Math.atan2(v.x, v.z), this.roll);
    this.prop.rotation.z += dt * 60;
    // Engine drone with Doppler shift relative to the listener.
    const d = p.distanceTo(g.playerPos);
    const radial = _v.copy(g.playerPos).sub(p).normalize().dot(v);
    const rate = clamp(340 / (340 - radial), 0.6, 1.6) * (this.falling ? 1.25 : 1);
    this.engine.set(Math.pow(clamp(1 - d / 420, 0, 1), 1.6), g.panOf(p), rate);
  }

  onBullet(part, point, dir, byPlayer) {
    const g = this.game;
    g.particles.spark(point);
    this.hp -= part === 'engine' ? 12 : 7;
    if (part === 'engine' || this.hp < 45) g.particles.smoke.spawn(point, { x: 0, y: 0.3, z: 0 }, 0.5, 0x3a3734, 2);
    if (byPlayer) { g.audio.hitMarker(); g.hud.hitMarker(this.hp <= 0); }
    if (this.hp <= 0 && !this.falling) {
      this.alive = false; this.falling = true; this.rollRate = (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 2);
      this.vel.y = Math.min(this.vel.y, 2);
      g.vehicleDestroyed(this, byPlayer ? 800 : 250, 'AIRCRAFT DOWN');
    }
  }

  onBlast() {}

  dispose() { this.engine.stop(); this.game.scene.remove(this.group); }
}
