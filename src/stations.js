import * as THREE from 'three';
import { MAP, heightAt, STATION_SITES } from './terrain.js';
import { buildGun } from './gun.js';
import { buildSoldier, animateSoldier, Ragdoll, rollLook, LOOK } from './soldier.js';
import { rollBody } from './personality.js';

// Friendly machine-gun nests. The player mans one; the crews of the others fight on their own.
//   skill       0..1  how fast and how precisely he lays the gun on a target
//   exp         0..1  experience: target priority, burst length, barrel discipline
//   nerve       0..1  how much fire and danger he takes before ducking
//   trait             one thing he is known for (TRAITS below)
//   size, build       height and bulk of the man
// A crew can be killed; a nest without a living gunner is overrun when the enemy reaches it.

export const TRAITS = {
  steady:    'steady',       // keeps his head under fire
  eagle:     'eagle-eyed',   // sees further and shoots tighter
  quick:     'quick hands',  // belt changes in half the time
  tough:     'tough',        // takes more punishment
  trigger:   'trigger-happy', // long bursts, runs the barrel hot
  traverse:  'fast traverse', // swings the gun onto new targets quickly
};

const SURNAMES = ['Brennan', 'Novak', 'Hayes', 'Moretti', 'Duval', 'Kowalski', 'Lindqvist', 'Reilly', 'Santos', 'Carter',
  'Pike', 'Lowe', 'Mercer', 'Abbott', 'Quinn', 'Varga', 'Doyle', 'Hollis', 'Marsh', 'Okoro', 'Petrov', 'Byrne'];
// Red Army names for Stalingrad.
const SOVIET_SURNAMES = ['Ivanov', 'Smirnov', 'Kuznetsov', 'Volkov', 'Morozov', 'Sokolov', 'Orlov', 'Lebedev', 'Nikitin',
  'Pavlenko', 'Bondarenko', 'Kovalenko', 'Tkachenko', 'Yakovlev', 'Akhmedov', 'Karimov', 'Gusev', 'Belov', 'Fedorov',
  'Melnik', 'Rustamov', 'Sergeyev', 'Abdullaev', 'Kravchuk'];
const BRITISH_SURNAMES = ['Atkins', 'Baker', 'Clarke', 'Dawson', 'Ellis', 'Fletcher', 'Griffiths', 'Harris', 'Jenkins', 'Kemp',
  'Lloyd', 'Morgan', 'Naylor', 'Owen', 'Parry', 'Rowe', 'Shaw', 'Taylor', 'Walsh', 'Wright', 'Hughes', 'Bell', 'Fraser', 'MacLeod'];
const AUSSIE_SURNAMES = ['Kelly', 'O\'Brien', 'McKay', 'Ryan', 'Murphy', 'Walsh', 'Thompson', 'Campbell', 'Hart', 'Doyle',
  'Bennett', 'Mitchell', 'Carroll', 'Lane', 'Gibbs', 'Fisher', 'Hogan', 'Sullivan', 'Ward', 'Dunn'];
const INDIAN_SURNAMES = ['Singh', 'Khan', 'Ram', 'Thapa', 'Gurung', 'Ahmed', 'Lal', 'Chand', 'Rai', 'Hussain', 'Das', 'Kumar',
  'Dutt', 'Pun', 'Bahadur', 'Shah', 'Ali', 'Nath'];
const FRENCH_SURNAMES = ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau',
  'Simon', 'Laurent', 'Lefebvre', 'Michel', 'Garcia', 'Roux', 'Fournier', 'Girard', 'Benali', 'Diallo', 'Mercier', 'Blanc'];
const NAMES_BY_KIT = { soviet: SOVIET_SURNAMES, british: BRITISH_SURNAMES, desert: BRITISH_SURNAMES, airborne: BRITISH_SURNAMES, aussie: AUSSIE_SURNAMES, indian: INDIAN_SURNAMES, french: FRENCH_SURNAMES };
export const surnames = () => NAMES_BY_KIT[LOOK.kit] || SURNAMES;
const SPARE_BELTS = 3;
const AI_RATE = 11;          // rounds per second (slightly slower than the player's gun to keep it cheap)
const AI_BELT = 250;
const HEAT_PER_SHOT = 0.0105, COOL_RATE = 0.24;
// Barrel soak: every round fired soaks a little more heat into the whole barrel and jacket, and it
// drains away only slowly. A soaked barrel heats up faster with every shot and sheds heat more
// slowly, so a gun that has been firing all battle runs hot far sooner than a fresh one.
export const SOAK_PER_SHOT = 0.0032, SOAK_DRAIN = 0.01;
export const soakHeat = (soak) => 1 + soak * 1.3;       // heat per shot multiplier
export const soakCool = (soak) => 1 - soak * 0.65;      // cooling rate multiplier
/** The weather on the barrel: rain and snow carry heat away faster; desert heat makes a gun run
 *  hot sooner and shed its heat slowly. Returns { heat, cool } multipliers. */
export function climate(game) {
  const c = game.weather.cur, desert = MAP.id === 'desert';
  return { heat: desert ? 1.3 : 1, cool: (desert ? 0.65 : 1) * (1 + Math.min(1, c.rain) * 0.45 + Math.min(1, c.snow) * 0.6) };
}
const YAW_ARC = 1.75; // ~100° each way: wide enough to fire across the front of the neighbouring nests
const clamp = THREE.MathUtils.clamp;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _v3 = new THREE.Vector3(), _sv = new THREE.Vector3();
const usedNames = new Set();

/** A surname not already in use on our line. */
export function pickName() {
  let name;
  for (let i = 0; i < 20; i++) { { const L = surnames(); name = L[(Math.random() * L.length) | 0]; } if (!usedNames.has(name)) break; }
  usedNames.add(name);
  return name;
}
export const releaseName = (n) => usedNames.delete(n);

export function rollCrew(expHint, body = null) {
  const exp = clamp(expHint ?? Math.random(), 0, 1);
  const skill = clamp(0.25 + exp * 0.5 + (Math.random() - 0.5) * 0.35, 0.15, 0.95);
  const keys = Object.keys(TRAITS), trait = keys[(Math.random() * keys.length) | 0];
  const nerve = clamp(0.3 + exp * 0.45 + (Math.random() - 0.5) * 0.4 + (trait === 'steady' ? 0.3 : 0), 0.1, 1);
  const b = body || rollBody();
  let name;
  for (let i = 0; i < 20; i++) { { const L = surnames(); name = L[(Math.random() * L.length) | 0]; } if (!usedNames.has(name)) break; }
  usedNames.add(name);
  const rank = exp > 0.72 ? 'Sgt.' : exp > 0.38 ? 'Cpl.' : 'Pvt.';
  const maxHp = Math.round((80 + exp * 40) * Math.pow(b.build, 0.8) * (trait === 'tough' ? 1.35 : 1));
  // The man who ran up keeps his own face and kit; a fresh crew rolls theirs.
  const look = b.look || rollLook({ ally: true, archetype: exp > 0.72 ? 'veteran' : exp < 0.2 ? 'recruit' : 'regular' });
  return { name, rank, skill, exp, nerve, trait, hp: maxHp, maxHp, alive: true, kills: 0, size: b.size, build: b.build, look };
}
export const crewLabel = (c) => `${c.rank} ${c.name}`;
/** 0..3 stars of experience for the HUD. */
export const crewStars = (c) => '★'.repeat(c.exp > 0.72 ? 3 : c.exp > 0.38 ? 2 : 1);

export class Station {
  constructor(game, site, idx) {
    this.game = game; this.site = site; this.idx = idx;
    this.name = site.name; this.facing = site.facing;
    this.mount = new THREE.Vector3(); this.aimPos = new THREE.Vector3(); this.pos = new THREE.Vector3();
    this.cover = 1; // fraction of the nest's sandbags still standing
    this.base = new THREE.Object3D();
    this.base.rotation.y = site.facing;
    game.scene.add(this.base);
    this.yawObj = new THREE.Object3D();
    this.yawObj.rotation.y = site.facing;
    this.place();
    this.pitchObj = new THREE.Object3D();
    this.yawObj.add(this.pitchObj);
    game.scene.add(this.yawObj);
    this.gun = buildGun();
    this.gun.group.remove(this.gun.light); // one muzzle light (the player's) is plenty
    this.gun.group.position.set(0, -0.1, 0.05);
    this.pitchObj.add(this.gun.group);
    this.gun.updateBelt(0, new THREE.Vector2(), AI_BELT, 0);
    this.crew = null; this.rig = null;
    this.reset();
  }

  /** Sit the nest on the current map's ground. */
  place() {
    const site = this.site, g0 = heightAt(site.x, site.z);
    this.ground = g0;
    // The map may have moved the nest and turned it (terrain.js copies its sites into ours).
    this.name = site.name; this.facing = site.facing;
    this.base.rotation.y = site.facing; this.yawObj.rotation.y = site.facing + (this.yaw || 0);
    // Gun pivot sits 0.45 m in front of the nest centre, along the nest's facing.
    const fx = -Math.sin(site.facing), fz = -Math.cos(site.facing);
    this.mount.set(site.x + fx * 0.45, g0 + 1.02, site.z + fz * 0.45);
    this.aimPos.set(site.x, g0 + 1.1, site.z);   // what the enemy shoots at
    this.pos.set(site.x, g0, site.z);
    this.base.position.copy(this.pos);
    this.yawObj.position.copy(this.mount);
  }

  reset(expHint) {
    this.overrun = false; this.isPlayer = false; this.repairGun();
    this.ammo = AI_BELT; this.heat = 0; this.soak = 0; this.overheated = false; this.reloading = 0; this.hitCallT = 0; this.fawT = 0; this.closeT = 0; this.holdT = 0; this.panicT = 0;
    // Spare belts in the nest; when they run out the gun falls silent until a runner brings more.
    this.beltLoad = SPARE_BELTS; this.belts = SPARE_BELTS; this.dry = false; this.resupT = 0;
    this.yaw = 0; this.pitch = -0.04;
    this.kills = 0;
    this.newCrew(expHint);
  }

  newCrew(expHint, body = null) {
    if (this.rig) this.rig.root.removeFromParent();
    if (this.crew) usedNames.delete(this.crew.name);
    this.crew = rollCrew(expHint, body);
    this.rig = buildSoldier({ ally: true, weapon: 'none', scale: this.crew.size, build: this.crew.build, look: this.crew.look, stripes: this.crew.rank === 'Sgt.' ? 3 : this.crew.rank === 'Cpl.' ? 2 : 0 });
    this.target = null; this.scanT = 0; this.burst = 0; this.pauseT = 1; this.fireAcc = 0;
    this.err = new THREE.Vector2(); this.pressure = 0; this.panicT = 0; this.shot = 0; this.beltT = 0;
    this.placeCrew();
  }

  get state() {
    if (this.isPlayer) return 'player';
    if (this.overrun) return 'overrun';
    return this.crew.alive ? 'manned' : 'silent';
  }

  /** Crew kneels at the gun, or beside it as loader when the player has taken the gun. */
  placeCrew() {
    if (!this.crew.alive) return;
    const root = this.rig.root;
    if (this.isPlayer) {
      this.base.add(root);
      root.position.set(0.95, 0, 0.15);
      root.rotation.set(0, Math.PI - 0.9, 0);
    } else {
      this.yawObj.add(root);
      root.position.set(0, -1.02 + 0.0, 0.62);
      root.rotation.set(0, Math.PI, 0);
    }
    this.gun.group.visible = !this.isPlayer;
  }

  /** A fresh gun on the mount where the wrecked one was (a nest retaken, a new battle). */
  repairGun() {
    this.wrecked = false; this.wrecker = null;
    this.gun.group.rotation.set(0, 0, 0);
    this.gun.group.position.set(0, -0.1, 0.05);
  }

  setPlayer(on) {
    this.isPlayer = on;
    if (this.crew.alive) this.placeCrew();
    this.gun.group.visible = !on;
  }

  /** Damage to the crew of this nest. */
  hurt(n, cause = 'shot') {
    const c = this.crew;
    if (!c.alive) return;
    c.hp -= n;
    this.pressure += n * 0.06;
    if (c.hp <= 0) { this.kill(cause); return; }
    // A real wound, not a graze: he yells it, once in a while.
    const game = this.game;
    if (n >= 10 && game.time >= (this.hitCallT || 0)) {
      this.hitCallT = game.time + 8;
      game.audio.shoutHit(this.isPlayer ? 1.2 : this.pos.distanceTo(game.playerPos), this.isPlayer ? 0.35 : game.panOf(this.pos), c.hp < c.maxHp * 0.35);
    }
  }

  kill(cause) {
    const c = this.crew, game = this.game;
    c.alive = false; c.hp = 0;
    const vel = new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.5, 1.5);
    const rd = new Ragdoll(this.rig, game.world, game.scene, game.bodyMat, vel);
    this.rig.root.removeFromParent();
    game.ragdolls.push(rd);
    if (cause === 'blast') rd.explode(_v.copy(this.pos).add(_d.set(0, 0, -2)), 6);
    const d = this.pos.distanceTo(game.playerPos);
    const v = clamp(1 - d / 110, 0.15, 1);
    const pitch = 0.9 + Math.random() * 0.2, pan = game.panOf(this.pos);
    if (!game.audio.yell(v, pan, pitch, d)) game.audio.deathScream(v, pan, pitch);
    game.notify(`${crewLabel(c)} is down!`, 'bad');
    game.ourLoss(this.pos);
    if (this.isPlayer) game.notify('No loader: belt changes are slower', 'warn');
  }

  // ---------------------------------------------------------------- AI gunner
  /** Pick what to shoot: threat-weighted by experience, noisy for green crews. */
  pickTarget() {
    const game = this.game, c = this.crew;
    let best = null, bestScore = 0;
    // What he can actually see: darkness (unless a flare is up), fog and rain cut his range.
    const range = (30 + 105 * game.weather.visibility) * (c.trait === 'eagle' ? 1.25 : 1);
    const runners = game.runners.filter((r) => r.alive && r.st !== this);
    const cover = runners.length > 0;
    const nearRunner = (e) => runners.some((r) => Math.abs(r.pos.x - e.pos.x) < 35 && e.pos.z < r.pos.z);
    for (const e of game.enemies) {
      if (!e.alive || e.isMedic || e.state === 'dragged') continue; // they leave stretcher parties alone
      if (e.team && e.team.kind === 'sniper' && e.state === 'mortarCrew' && !(e.team.revealT > 0)) continue; // a hidden sniper shows only when he fires
      const d = _v.copy(e.pos).sub(this.mount).length();
      if (d > range && !(game.searchlights && game.searchlights.lit(e.pos))) continue; // a man in a searchlight is seen at any range
      if (game.smokeBetween(this.mount, _sv.set(e.pos.x, e.pos.y + 1, e.pos.z)) > 0.6) continue; // lost in the smoke
      const ly = this.localYaw(e.pos);
      if (Math.abs(ly) > (this.site.arc || YAW_ARC)) continue; // a nest in a house only reaches what its walls let it
      if (this.friendInLine(e.pos)) continue;
      let s = 100 / (d + 6);
      // Helping a neighbour: men closing on another nest are fired on from the flank.
      const near = this.nearOtherNest(e.pos);
      if (near) s *= (near.isPlayer ? 1.8 : 1.5) + c.exp;
      if (d < 25) s *= 1 + c.exp * 1.5;                       // veterans deal with whoever is closest to the wire
      if (e.weapon === 'flamer') s *= 1 + c.exp * 2.5;
      if (e.team && e.team.deployed) s *= 1 + c.exp * 2;                        // old hands know to silence a mortar
      if (e.grenadier) s *= 1 + c.exp * 1.2;
      if (e.officer) s *= 1 + c.exp;
      if (e.vehicle && e.seat && e.seat.role === 'gunner') s *= 1.5 + c.exp;
      if (e.prone) s *= 0.55;
      if (e.state === 'flee') s *= 0.4 + (1 - c.exp) * 0.6;   // experienced men don't waste rounds on runners
      if (this.target && this.target.e === e) s *= 1.35;     // stick with the current target
      // Covering fire: whoever is shooting at one of our replacements gets hosed first.
      if (cover && e.runTarget && e.runTarget.alive) s *= 3 + c.exp * 3;
      else if (cover && nearRunner(e)) s *= 1.5 + c.exp;
      s *= 1 + (Math.random() - 0.5) * (1 - c.skill) * 1.6;
      if (s > bestScore) { bestScore = s; best = { e, cover: cover && (e.runTarget && e.runTarget.alive || nearRunner(e)) }; }
    }
    // Dogs: fast and hard to hit, but deadly once over the sandbags. Close ones come first.
    for (const d of game.dogs) {
      if (!d.alive) continue;
      const dd = d.pos.distanceTo(this.mount);
      if (dd > range * 0.8 || Math.abs(this.localYaw(d.pos)) > (this.site.arc || YAW_ARC)) continue;
      if (this.friendInLine(d.pos)) continue;
      let s = (110 / (dd + 4)) * (1 + c.exp) * (d.state === 'maul' ? (d.target === this ? 4 : 2.5) : 1);
      if (this.target && this.target.dog === d) s *= 1.35;
      if (s > bestScore) { bestScore = s; best = { dog: d }; }
    }
    // Aircraft passing low over the nest.
    for (const p of game.gliders ? [...game.planes, ...game.gliders.airborne] : game.planes) {
      if (!p.alive) continue;
      const d = p.pos.distanceTo(this.mount);
      if (d > Math.min(120, range + 20) || p.pos.z > this.mount.z + 5) continue;
      if (Math.abs(this.localYaw(p.pos)) > (this.site.arc || YAW_ARC)) continue;
      // Under a roof (a dugout or bunker) only a plane low enough to show through the slit.
      if (this.site.shelter && this.site.shelter !== 'house' && (p.pos.y - this.mount.y) / Math.max(1, Math.hypot(p.pos.x - this.mount.x, p.pos.z - this.mount.z)) > 0.4) continue;
      const s = (60 / (d + 10)) * (0.6 + c.exp);
      if (s > bestScore) { bestScore = s; best = { plane: p }; }
    }
    return best;
  }

  /** Another of our nests lies across the line of fire to `p`: hold fire. */
  friendInLine(p) {
    const ax = this.mount.x, az = this.mount.z, dx = p.x - ax, dz = p.z - az, L2 = dx * dx + dz * dz;
    if (L2 < 1) return false;
    for (const st of this.game.stations) {
      if (st === this) continue;
      const t = ((st.pos.x - ax) * dx + (st.pos.z - az) * dz) / L2;
      if (t <= 0 || t > 1.05) continue;
      const qx = ax + dx * t - st.pos.x, qz = az + dz * t - st.pos.z;
      if (qx * qx + qz * qz < 2.6 * 2.6) return true;
    }
    return false;
  }

  /** The other nest (if any) this attacker is closing on. */
  nearOtherNest(p) {
    for (const st of this.game.stations) {
      if (st === this || st.overrun) continue;
      const dx = p.x - st.pos.x, dz = p.z - st.pos.z;
      if (dx * dx + dz * dz < 22 * 22 && Math.abs(this.localYaw(p)) > 0.75) return st;
    }
    return null;
  }

  localYaw(p) {
    const dx = p.x - this.mount.x, dz = p.z - this.mount.z;
    let a = Math.atan2(-dx, -dz) - this.facing;
    return Math.atan2(Math.sin(a), Math.cos(a));
  }

  targetPoint(out) {
    const t = this.target;
    if (t.plane) {
      const d = t.plane.pos.distanceTo(this.mount);
      // A glider is big and slow: they hold on the fuselage rather than lead it.
      if (t.plane.kind === 'glider') return out.copy(t.plane.pos);
      return out.copy(t.plane.pos).addScaledVector(t.plane.vel, d / 760);
    }
    if (t.dog) return t.dog.center(out).addScaledVector(t.dog.vel, out.distanceTo(this.mount) / 760);
    out.setFromMatrixPosition(t.e.rig.parts.torso.matrixWorld);
    const d = out.distanceTo(this.mount);
    return out.addScaledVector(t.e.vel, d / 760);
  }

  validTarget() {
    const t = this.target;
    if (!t) return false;
    if (t.plane) return t.plane.alive && t.plane.pos.z < this.mount.z + 5;
    if (t.dog) return t.dog.alive && Math.abs(this.localYaw(t.dog.pos)) <= YAW_ARC;
    return t.e.alive && t.e.state !== 'dragged' && Math.abs(this.localYaw(t.e.pos)) <= YAW_ARC
      && this.game.smokeBetween(this.mount, _sv.set(t.e.pos.x, t.e.pos.y + 1, t.e.pos.z)) < 0.8; // gone into the smoke
  }

  update(dt) {
    const game = this.game, c = this.crew, g = this.gun;
    g.flash.visible = false;
    const L = game.nestLights[this.idx];
    if (L && L.intensity > 0) { L.intensity *= Math.pow(0.5, dt * 60); if (L.intensity < 0.3 || this.isPlayer) L.intensity = 0; }
    this.heat = Math.max(0, this.heat - COOL_RATE * dt * (this.burst > 0 ? 0.35 : 1) * soakCool(this.soak || 0) * climate(game).cool);
    if (!(this.burst > 0)) this.soak = Math.max(0, (this.soak || 0) - SOAK_DRAIN * dt);
    if (this.overheated && this.heat < 0.4) this.overheated = false;
    g.heatMat.emissive.setRGB(this.heat * 0.9, this.heat * 0.18, 0);
    if (this.heat > 0.3 && Math.random() < dt * this.heat * 10) {
      g.vents[(Math.random() * g.vents.length) | 0].getWorldPosition(_v);
      game.particles.heatSmoke(_v, this.heat);
    }
    // Feed cover up while he changes belts; the barrel smokes a little after each burst.
    this.afterSmoke = Math.max(0, (this.afterSmoke || 0) - dt * 0.09);
    const rl = this.reloading > 0 && this.reloadT0 ? 1 - this.reloading / this.reloadT0 : 1;
    if (g.group.visible) g.tick(dt, this.reloading > 0 && rl > 0.04 && rl < 0.86 ? 1 : 0,
      this.burst > 0 ? 0 : Math.min(1, this.afterSmoke * 0.8 + this.heat * 0.3), (p, k, m) => game.particles.wisp(p, k, m));
    // A long burst leaves the barrel smoking; the plume drifts off downwind.
    const busy = this.burst > 0;
    if (!busy) this.burstLen = 0;
    this.plumeLoad = Math.max(0, (this.plumeLoad || 0) - (busy ? 0 : dt * 0.1 * (1 - this.heat * 0.5)));
    const wet = game.weather.cur.rain;
    if (g.group.visible) g.plume(dt, this.plumeLoad * (busy ? 0.3 : 1) + (wet > 0.2 && this.heat > 0.35 ? this.heat * 0.4 : 0),
      (p, k, sx, sz) => game.particles.barrelSmoke(p, k, sx, sz, wet));
    if (!c.alive || this.isPlayer) {
      if (c.alive) this.animateLoader(dt);
      else { this.pitch += (-0.3 - this.pitch) * dt * 2; this.pitchObj.rotation.x = this.pitch; } // gun sags on its mount
      return;
    }
    if (this.overrun) return;

    // Danger nearby rattles the crew; nerve decides how much it takes to make him duck.
    this.pressure = Math.max(0, this.pressure - dt * (0.25 + c.nerve * 0.3));
    for (const e of game.enemies) {
      if (e.alive && !e.isMedic && e.target === this && e.pos.distanceToSquared(this.pos) < 225) this.pressure += dt * 0.25;
    }
    if (this.panicT > 0) {
      this.panicT -= dt;
      animateSoldier(this.rig, 'crouch', 0, Math.min(1, dt * 8));
      this.burst = 0;
      return;
    }
    if (this.pressure > 1.3 + c.nerve * 3 && Math.random() < dt * (1.2 - c.nerve)) {
      this.panicT = 1.2 + (1 - c.nerve) * 3 * Math.random();
      if (Math.random() < 0.5) game.radio.nest(this, 'pinned');
    }

    // Out of belts: wait for the ammunition runner.
    if (this.dry) {
      this.burst = 0;
      if ((this.resupT -= dt) <= 0) { this.dry = false; this.belts = 3; this.reloading = this.reloadT0 = 2.5; game.radio.nest(this, 'resupplied'); }
    }
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) { this.reloading = 0; this.ammo = AI_BELT; this.beltT = 0; }
    }

    // Look for targets: green crews react slowly.
    this.scanT -= dt;
    if (this.scanT <= 0 || !this.validTarget()) {
      const prev = this.target;
      this.target = this.pickTarget();
      this.scanT = 0.5 + (1 - c.skill) * 1.3 + Math.random() * 0.4;
      if (this.target && (!prev || prev.e !== this.target.e)) this.pauseT = Math.max(this.pauseT, (1 - c.skill) * 0.5);
    }
    // Ordered to cease fire: he waits on the gun, finger off the trigger.
    if (this.holdT > 0) { this.holdT -= dt; this.target = null; this.burst = 0; }
    // Lay the gun: turn rate and steadiness come from skill; pressure and heat make it worse.
    // A veteran's hands are steadier and his rounds group a little tighter (up to 15%).
    const vet = 1 - 0.15 * Math.max(0, (c.exp - 0.6) / 0.4);
    this.vet = vet;
    const shake = (0.003 + (1 - c.skill) * 0.016 + Math.min(1, this.pressure) * 0.01 + this.heat * 0.006) * vet;
    this.err.x = this.err.x * 0.92 + (Math.random() - 0.5) * shake;
    this.err.y = this.err.y * 0.92 + (Math.random() - 0.5) * shake * 0.6;
    let onTarget = false;
    if (this.target) {
      this.targetPoint(_v);
      const ly = this.localYaw(_v);
      const hd = Math.hypot(_v.x - this.mount.x, _v.z - this.mount.z);
      const lp = Math.atan2(_v.y - this.mount.y - 0.02, hd);
      const turn = (0.9 + c.skill * 2.4) * (c.trait === 'traverse' ? 1.5 : 1) * dt;
      const dy = clamp(ly - this.yaw, -turn, turn), dp = clamp(lp - this.pitch, -turn, turn);
      this.yaw += dy; this.pitch += dp;
      onTarget = Math.abs(ly - this.yaw) < 0.04 && Math.abs(lp - this.pitch) < 0.04;
    } else {
      // Sweep slowly back toward the centre of his arc.
      this.yaw += (Math.sin(game.time * 0.2 + this.idx) * 0.4 - this.yaw) * dt * 0.5;
      this.pitch += (-0.03 - this.pitch) * dt;
    }
    this.yaw = clamp(this.yaw, -(this.site.arc || YAW_ARC), this.site.arc || YAW_ARC);
    this.pitch = clamp(this.pitch, -0.35, 0.9);
    this.yawObj.rotation.y = this.facing + this.yaw + this.err.x;
    this.pitchObj.rotation.x = this.pitch + this.err.y;

    // Burst discipline: veterans fire short bursts and let the barrel cool; recruits hold the trigger.
    // Covering a replacement: long sweeping bursts, barrel be damned.
    const covering = !!(this.target && this.target.cover);
    if (covering) {
      // One call per replacement, from the first nest to open up.
      const r = game.runners.find((x) => x.alive && x.st !== this && !x.covered);
      if (r) {
        r.covered = true;
        const n = this.name.toLowerCase();
        game.notify(`${n[0].toUpperCase() + n.slice(1)} giving covering fire`, 'info');
      }
    }
    const heatLimit = covering ? 0.9 : Math.min(0.97, 0.5 + (1 - c.exp) * 0.48 + (c.trait === 'trigger' ? 0.2 : 0));
    const canFire = this.target && onTarget && this.reloading === 0 && !this.overheated && this.ammo > 0;
    if (this.burst > 0 && canFire) {
      this.fireAcc += dt * AI_RATE;
      while (this.fireAcc >= 1 && this.burst > 0) {
        this.fireAcc--; this.burst--;
        this.fireShot();
        if (this.ammo <= 0) {
          this.burst = 0;
          if (this.belts > 0 || game.cheat('infAmmo')) {
            this.belts--; this.reloading = this.reloadT0 = (3.6 - c.skill) * (c.trait === 'quick' ? 0.5 : 1);
            game.radio.nest(this, 'reload');
            // His last belt going in: he calls it, so you know that gun will soon fall silent.
            const d = this.pos.distanceTo(game.playerPos), pan = game.panOf(this.pos);
            if (!(this.belts === 0 && !game.cheat('infAmmo') && game.audio.shoutLowAmmo(d, pan))) game.audio.shoutReload(d, pan);
            if (this.pos.distanceTo(game.playerPos) < 70) game.audio.reload(this.reloadT0, this.pos.distanceTo(game.playerPos), game.panOf(this.pos));
          } else {
            this.dry = true; this.resupT = 11 + Math.random() * 7;
            game.radio.nest(this, 'dry');
            game.audio.shoutAmmo(this.pos.distanceTo(game.playerPos), game.panOf(this.pos));
          }
        }
        if (this.heat > heatLimit) this.burst = 0;
      }
      if (this.burst <= 0) this.pauseT = covering ? 0.25 + Math.random() * 0.3 : 0.35 + c.exp * 0.6 + Math.random() * 0.5;
    } else {
      this.fireAcc = Math.min(1, this.fireAcc);
      this.pauseT -= dt;
      if (this.pauseT <= 0 && canFire && this.heat < heatLimit - 0.1) {
        this.burst = covering ? Math.round(16 + Math.random() * 14)
          : Math.round((c.exp > 0.6 ? 5 + Math.random() * 5 : c.exp > 0.3 ? 8 + Math.random() * 8 : 12 + Math.random() * 18) * (c.trait === 'trigger' ? 1.6 : 1));
      }
    }
    if (this.overheated) this.burst = 0;
    animateSoldier(this.rig, 'mg', 0, Math.min(1, dt * 8));
    // The gunner's body takes a little of the gun's vibration.
    if (this.burst > 0) this.rig.root.position.z = 0.62 + (Math.random() - 0.5) * 0.01;
    this.beltT -= dt;
    if (this.beltT <= 0) { this.beltT = 0.12; this.gun.updateBelt(this.burst > 0 ? Math.random() * 2 : 0, _v2.set(0, 0, 0), this.reloading > 0 ? 0 : this.ammo, 0); }
  }

  animateLoader(dt) {
    const game = this.game;
    const working = game.reloading > 0;
    animateSoldier(this.rig, working ? 'treat' : 'crouch', game.time * 6, Math.min(1, dt * 6));
  }

  fireShot() {
    const game = this.game, c = this.crew, g = this.gun;
    this.ammo--; this.shot++;
    this.heat = Math.min(1, this.heat + HEAT_PER_SHOT * soakHeat(this.soak || 0) * climate(game).heat); this.soak = Math.min(1, (this.soak || 0) + SOAK_PER_SHOT);
    this.afterSmoke = Math.min(1.4, (this.afterSmoke || 0) + 0.03);
    this.burstLen = (this.burstLen || 0) + 1;
    if (this.burstLen > 15) this.plumeLoad = Math.min(1.6, (this.plumeLoad || 0) + 0.018 * (1 + this.heat));
    if (this.heat >= 1 && !this.overheated) { this.overheated = true; game.radio.nest(this, 'hot'); game.audio.shoutHot(this.pos.distanceTo(game.playerPos), game.panOf(this.pos)); }
    g.showFlash();
    // The flash lights up the nest and the ground round it, most of all at night.
    const L = game.nestLights[this.idx];
    if (L && L.visible) {
      const nk = game.nightDark();
      g.muzzle.getWorldPosition(L.position);
      L.intensity = (2.4 + Math.random() * 1.4) * (0.3 + nk * 2.2);
      L.distance = 8 + nk * 22;
    }
    this.yawObj.updateMatrixWorld(true);
    g.muzzle.getWorldPosition(_v);
    g.muzzle.getWorldQuaternion(_q);
    _d.set(0, 0, -1).applyQuaternion(_q);
    // Dug-in mortar crews at long range and anything in poor light are hard to hit.
    const t = this.target;
    const cov = !!(t && t.cover);
    const spread = (c.trait === 'eagle' ? 0.0025 : 0.004) + (1 - c.skill) * 0.01 + this.heat * 0.01 + (t && t.e && t.e.team ? 0.014 : 0) + (1 - game.weather.visibility) * 0.008
      + (cov ? 0.008 : 0); // sweeping the area rather than picking off one man
    const spreadV = spread * (this.vet ?? 1);
    _d.x += (Math.random() - 0.5) * spreadV * 2; _d.y += (Math.random() - 0.5) * spreadV * 2; _d.z += (Math.random() - 0.5) * spreadV * 2;
    _d.normalize();
    const origin = _v.clone();
    if (Math.random() < 0.3) game.particles.muzzleSmoke(origin, _d);
    // Spent brass out to the right of the gun, a link every other round.
    g.ejector.getWorldPosition(_v2);
    this.yawObj.getWorldQuaternion(_q);
    game.casings.eject(_v2, _v3.set(0.8 + Math.random() * 0.6, 0.7 + Math.random() * 0.6, 0.35 + Math.random() * 0.3).applyQuaternion(_q), false, this.shot % 2 === 0);
    const hit = game.traceBullet(origin, _d);
    const end = hit ? hit.point : _v2.copy(origin).addScaledVector(_d, 250);
    if (this.shot % 3 === 0) game.spawnTracer(origin, end, !!hit && (hit.kind === 'ground' || hit.kind === 'prop'));
    game.resolveHit(hit, _d.clone(), origin, this);
    // Rounds cracking overhead pin men down; covering fire is meant to do just that.
    game.suppressNear(origin, _d, hit ? hit.distance : 250, cov ? 2.2 : 0.8, cov ? 4.5 : 3);
    const pd = this.mount.distanceTo(game.playerPos);
    if (this.shot % 2 === 0 || pd < 40) game.audio.mgDistant(pd, game.panOf(this.mount));
  }
}

export function createStations(game) {
  return STATION_SITES.map((s, i) => new Station(game, s, i));
}
