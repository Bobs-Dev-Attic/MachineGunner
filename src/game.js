import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTerrain, heightAt, raycastTerrain, scorch } from './terrain.js';
import { createEnvironment, WIRE_LINES } from './environment.js';
import { buildSoldier, animateSoldier, Ragdoll, GROUP } from './soldier.js';
import { buildGun } from './gun.js';
import { Particles } from './particles.js';

const FIRE_RATE = 14;        // rounds per second
const BELT = 250;
const RELOAD_TIME = 3.2;
const HEAT_PER_SHOT = 0.0105;
const COOL_RATE = 0.24;
const MAX_CORPSES = 28;
const YAW_LIMIT = 1.15, PITCH_MIN = -0.38, PITCH_MAX = 0.22;
const JUMP_TIME = 0.55;
const MAX_FIRES = 26;

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _dir = new THREE.Vector3();
const raycaster = new THREE.Raycaster();

export class Game {
  constructor(renderer, audio, hud) {
    this.renderer = renderer; this.audio = audio; this.hud = hud;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.03, 320);

    // ---- physics
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.solver.iterations = 10;
    this.groundMat = new CANNON.Material('ground');
    this.bodyMat = new CANNON.Material('body');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.groundMat, this.bodyMat, { friction: 0.7, restitution: 0.05 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.bodyMat, this.bodyMat, { friction: 0.5, restitution: 0.05 }));
    this.world.defaultContactMaterial.friction = 0.6;

    this.terrain = createTerrain(this.scene, this.world, this.groundMat);
    // Ground bodies belong to the GROUND collision group.
    for (const b of this.world.bodies) { b.collisionFilterGroup = GROUP.GROUND; b.collisionFilterMask = GROUP.RAGDOLL | GROUP.DEBRIS; }
    this.env = createEnvironment(this.scene, this.world, this.groundMat);
    for (const b of this.world.bodies) { b.collisionFilterGroup = GROUP.GROUND; b.collisionFilterMask = GROUP.RAGDOLL | GROUP.DEBRIS; }
    this.wind = new THREE.Vector3(1.1, 0, 0.35);
    this.particles = new Particles(this.scene, this.wind);
    this.fires = [];

    // Distant artillery flashes on the horizon.
    this.horizonFlash = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.horizonFlash.visible = false;
    this.scene.add(this.horizonFlash);
    // Ambient orange light that pulses when flames are close.
    this.flameLight = new THREE.PointLight(0xff7a2a, 0, 25, 2);
    this.flameLight.position.set(0, heightAt(0, 0) + 1.5, -4);
    this.scene.add(this.flameLight);

    // ---- gun rig: yaw -> pitch -> (gun, camera)
    const g0 = heightAt(0, 0);
    this.yawObj = new THREE.Object3D();
    this.yawObj.position.set(0, g0 + 1.02, -0.45);
    this.pitchObj = new THREE.Object3D();
    this.yawObj.add(this.pitchObj);
    this.scene.add(this.yawObj);
    this.gun = buildGun();
    this.pitchObj.add(this.gun.group);
    this.gunBase = new THREE.Vector3(0.17, -0.1, -0.1);
    this.gunAds = new THREE.Vector3(0, 0.07, -0.05);
    this.gunPos = new THREE.Vector3();
    this.gun.group.position.copy(this.gunBase);
    this.camBase = new THREE.Vector3(0, 0.2, 0.68);
    this.camera.position.copy(this.camBase);
    this.pitchObj.add(this.camera);
    this.playerPos = new THREE.Vector3(0, g0 + 1.1, 0);

    // Tracer pool
    this.tracers = [];
    const tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 2.6);
    const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffc46b });
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(tracerGeo, tracerMat);
      m.visible = false; this.scene.add(m);
      this.tracers.push({ mesh: m, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, len: 0, active: false });
    }
    // Explosion flash light
    this.boomLight = new THREE.PointLight(0xff9a40, 0, 40, 2);
    this.scene.add(this.boomLight);

    this.grenadeGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.3, 5);
    this.grenadeMat = new THREE.MeshLambertMaterial({ color: 0x3a3a2a, flatShading: true });

    this.reset();
  }

  reset() {
    for (const e of this.enemies || []) this.scene.remove(e.rig.root);
    for (const r of this.ragdolls || []) r.dispose();
    for (const g of this.grenades || []) this.scene.remove(g.mesh);
    this.enemies = []; this.ragdolls = []; this.grenades = []; this.shells = [];
    this.yaw = 0; this.pitch = -0.06;
    this.health = 100;
    this.ammo = BELT; this.reloading = 0;
    this.heat = 0; this.overheated = false;
    this.fireAcc = 0; this.shotCount = 0; this.sustained = 0;
    this.shake = 0;
    this.wave = 0; this.kills = 0; this.score = 0; this.headshots = 0;
    this.toSpawn = 0; this.spawnTimer = 0; this.breakTimer = 3; this.inBreak = true;
    this.arty = 1; this.ambientTimer = 8;
    this.time = 0; this.over = false;
    this.firing = false; this.zoom = false; this.zoomT = 0;
    // Gun recoil springs: z kick, muzzle climb (x), yaw (y) and roll (z).
    this.rec = { z: 0, vz: 0, x: 0, vx: 0, y: 0, vy: 0, r: 0, vr: 0, bolt: 0 };
    this.drift = new THREE.Vector2();   // wandering aim while holding the trigger
    this.beltFeed = 0; this.beltSway = new THREE.Vector2(); this.beltSwayV = new THREE.Vector2(); this.lastYaw = 0;
    this.heatSmokeAcc = 0;
    this.flameGlow = 0; this.horizonT = 3; this.screenT = 20;
    // Permanent fires on the wrecks; everything else burns out.
    this.fires = this.env.wrecks.map((p) => ({ pos: p.clone(), life: Infinity, scale: 1.4, plume: true, acc: 0, pacc: 0 }));
    this.hud.update(this);
  }

  // ------------------------------------------------------------ input hooks
  aim(dx, dy) {
    const fovScale = this.camera.fov / 68; // finer aim when zoomed
    // A heavy gun bucking under sustained fire is sluggish to steer.
    const heft = this.firing ? 1 - 0.35 * this.sustained : 1;
    dx *= heft; dy *= heft;
    this.yaw = THREE.MathUtils.clamp(this.yaw - dx * fovScale, -YAW_LIMIT, YAW_LIMIT);
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * fovScale, PITCH_MIN, PITCH_MAX);
  }
  toggleZoom(on) { this.zoom = on === undefined ? !this.zoom : on; }
  reload() {
    if (this.reloading > 0 || this.ammo === BELT || this.over) return;
    this.reloading = RELOAD_TIME;
    this.audio.reload();
  }
  callArtillery() {
    if (this.arty <= 0 || this.over) return;
    const alive = this.enemies.filter((e) => e.alive);
    if (!alive.length) return;
    this.arty--;
    const c = new THREE.Vector3();
    for (const e of alive) c.add(e.pos);
    c.divideScalar(alive.length);
    c.z = Math.min(c.z, -22); // never on our own trench
    this.audio.whistle();
    for (let i = 0; i < 8; i++) {
      // Bias shells toward actual enemy positions.
      const tgt = Math.random() < 0.6 ? alive[(Math.random() * alive.length) | 0].pos : c;
      const p = new THREE.Vector3(tgt.x + (Math.random() - 0.5) * 12, 0, Math.min(-18, tgt.z + (Math.random() - 0.5) * 12));
      this.shells.push({ pos: p, t: 1.3 + i * 0.35 + Math.random() * 0.2 });
    }
    this.hud.banner('ARTILLERY INBOUND', 1.5);
  }

  // ------------------------------------------------------------ waves
  startWave() {
    this.wave++;
    this.inBreak = false;
    this.toSpawn = 6 + this.wave * 4;
    this.spawnTimer = 0.5;
    this.officerPending = this.wave >= 2;
    this.hud.banner(`WAVE ${this.wave}`, 2.2);
    if (this.wave >= 2 && Math.random() < 0.5) this.screenT = 4 + Math.random() * 4; // attack behind smoke
    this.audio.whistleBlow();
  }

  spawnEnemy(force = {}) {
    const grenadier = force.weapon ? false : this.wave >= 2 && Math.random() < Math.min(0.35, 0.12 + this.wave * 0.025);
    const officer = !grenadier && this.officerPending && Math.random() < 0.3;
    if (officer) this.officerPending = false;
    let weapon = 'rifle';
    const r = Math.random();
    if (!grenadier && !officer && this.wave >= 2 && r < Math.min(0.22, 0.06 + (this.wave - 2) * 0.04)) weapon = 'flamer';
    else if (!grenadier && r > 0.68) weapon = 'smg';
    if (force.weapon) weapon = force.weapon;
    const rig = buildSoldier({ grenadier, officer, weapon });
    const x = (Math.random() - 0.5) * 100, z = -88 - Math.random() * 25;
    const e = {
      rig, grenadier, officer, alive: true,
      pos: new THREE.Vector3(x, heightAt(x, z), z), vel: new THREE.Vector3(),
      weapon, hp: officer ? 140 : weapon === 'flamer' ? 120 : 100,
      speed: (3.0 + Math.random() * 1.2 + this.wave * 0.08) * (grenadier ? 1.15 : weapon === 'flamer' ? 0.85 : 1),
      state: 'advance', stateT: 2 + Math.random() * 4, phase: Math.random() * 6,
      lane: x * 0.25 + (Math.random() - 0.5) * 20, zig: 0, zigT: 0,
      suppress: 0, fireT: 0, thrown: false, throwT: 0, blend: 1,
      jumpT: 0, jumped: [], wounded: false, prone: false, proneFire: 0, proneShot: false,
      flameRange: 13 + Math.random() * 4, flameT: 0, flameOn: false, flameAcc: 0, flameSnd: 0, burnAcc: 0,
    };
    for (const m of rig.hitMeshes) m.userData.enemy = e;
    rig.root.position.copy(e.pos);
    this.scene.add(rig.root);
    this.enemies.push(e);
    if (officer) this.audio.whistleBlow();
  }

  /** Enemy smoke screen: canisters land across no-man's land and pour out cover. */
  smokeScreen() {
    const z = -40 - Math.random() * 30;
    const n = 3 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 14 + (Math.random() - 0.5) * 6;
      this.addFire(new THREE.Vector3(x, heightAt(x, z), z + (Math.random() - 0.5) * 8), 16 + Math.random() * 6, 1, 'screen');
    }
    this.hud.banner('ENEMY SMOKE', 1.5);
  }

  addFire(pos, life, scale = 1, kind = 'fire', follow = null) {
    if (this.fires.length >= MAX_FIRES) {
      const i = this.fires.findIndex((f) => f.life !== Infinity);
      if (i < 0) return; this.fires.splice(i, 1);
    }
    this.fires.push({ pos, life, scale, kind, follow, acc: 0, pacc: 0, plume: kind === 'fire' && scale > 0.8 });
  }

  updateFires(dt) {
    for (const f of this.fires) {
      f.life -= dt;
      if (f.follow) f.pos.copy(f.follow.position);
      const fade = Math.min(1, f.life / 3);
      if (f.kind === 'screen') {
        f.acc += dt * 5 * fade;
        while (f.acc >= 1) { f.acc--; this.particles.screen(f.pos, f.scale); }
        continue;
      }
      f.acc += dt * 14 * f.scale * fade;
      while (f.acc >= 1) { f.acc--; this.particles.burn(f.pos, f.scale); }
      f.pacc += dt * (f.plume ? 5 : 2.5) * fade;
      while (f.pacc >= 1) { f.pacc--; this.particles.plume(f.pos, f.scale); }
    }
    this.fires = this.fires.filter((f) => f.life > 0);
  }

  // ------------------------------------------------------------ shooting
  fireShot() {
    this.ammo--; this.shotCount++;
    this.heat = Math.min(1, this.heat + HEAT_PER_SHOT);
    if (this.heat >= 1 && !this.overheated) { this.overheated = true; this.audio.overheat(); this.hud.banner('BARREL OVERHEATED', 1.2); }
    this.sustained = Math.min(1, this.sustained + 0.045);
    this.audio.mgShot();
    this.shake = Math.min(this.shake + 0.05, 0.45);
    // Recoil springs: the gun slams back, the muzzle climbs and twists.
    const r = this.rec, sus = this.sustained;
    r.vz += 1.1 + Math.random() * 0.4;
    r.vx += 1.6 + Math.random() * 1.2 + sus * 1.5;
    r.vy += (Math.random() - 0.5) * (1.5 + sus * 2.5);
    r.vr += (Math.random() - 0.5) * 3;
    r.bolt = 1;
    // The aim itself climbs and wanders more the longer the trigger is held.
    this.pitch = Math.min(PITCH_MAX, this.pitch + 0.0022 + sus * 0.0045 + Math.random() * 0.0015);
    this.drift.x = this.drift.x * 0.8 + (Math.random() - 0.5) * (0.0015 + sus * 0.0055);
    this.drift.y = this.drift.y * 0.8 + (Math.random() - 0.35) * (0.0008 + sus * 0.0035);
    this.yaw = THREE.MathUtils.clamp(this.yaw + this.drift.x, -YAW_LIMIT, YAW_LIMIT);
    this.pitch = THREE.MathUtils.clamp(this.pitch + this.drift.y, PITCH_MIN, PITCH_MAX);
    this.beltFeed = Math.min(this.beltFeed + 1, 3);

    const g = this.gun;
    g.showFlash();
    g.light.intensity = 7 + Math.random() * 4;
    g.muzzle.getWorldPosition(_v);
    this.camera.getWorldDirection(_v2);
    this.particles.muzzleSmoke(_v, _v2);
    if (Math.random() < 0.35) this.particles.fire.spawn(_v.addScaledVector(_v2, 0.15), { x: _v2.x * 3, y: _v2.y * 3, z: _v2.z * 3 }, 0.05, 0xffc060, 0.05);
    // Spent casing
    g.ejector.getWorldPosition(_v);
    this.yawObj.updateMatrixWorld();
    _v2.set(1.5 + Math.random(), 1.2 + Math.random(), 0.3).applyQuaternion(this.yawObj.quaternion);
    this.particles.casing(_v, _v2);

    // Hitscan from crosshair with spread from heat and sustained fire.
    const spread = 0.003 + this.sustained * 0.011 + this.heat * 0.012;
    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    this.camera.getWorldDirection(_dir);
    _dir.x += (Math.random() - 0.5) * spread * 2; _dir.y += (Math.random() - 0.5) * spread * 2; _dir.z += (Math.random() - 0.5) * spread * 2;
    _dir.normalize();
    const hit = this.traceBullet(origin, _dir);
    const end = hit ? hit.point : origin.clone().addScaledVector(_dir, 250);

    if (this.shotCount % 3 === 0) {
      const tr = this.tracers.find((t) => !t.active);
      if (tr) { g.muzzle.getWorldPosition(tr.from); tr.to.copy(end); tr.t = 0; tr.len = tr.from.distanceTo(end); tr.active = true; tr.mesh.visible = true; }
    }
    this.resolveHit(hit, _dir, origin);
    this.suppressNear(origin, _dir, hit ? hit.distance : 250);
  }

  traceBullet(origin, dir) {
    let best = null;
    const consider = (d, data) => { if (d < (best ? best.distance : Infinity)) best = { distance: d, ...data }; };

    raycaster.set(origin, dir); raycaster.far = 260;
    // Living enemies: cheap sphere test first, then per-part boxes.
    const meshes = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      _v.setFromMatrixPosition(e.rig.parts.torso.matrixWorld);
      const along = _v2.copy(_v).sub(origin).dot(dir);
      if (along < 0) continue;
      const closest = _v2.copy(origin).addScaledVector(dir, along);
      if (closest.distanceToSquared(_v) < 2.4) meshes.push(...e.rig.hitMeshes);
    }
    for (const r of this.ragdolls) {
      for (const m of r.meshes) {
        _v.copy(m.position);
        const along = _v2.copy(_v).sub(origin).dot(dir);
        if (along > 0 && _v2.copy(origin).addScaledVector(dir, along).distanceToSquared(_v) < 0.6) meshes.push(m);
      }
    }
    if (meshes.length) {
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length) consider(hits[0].distance, { point: hits[0].point, object: hits[0].object, kind: 'body' });
    }
    const ph = raycaster.intersectObjects(this.env.props, false);
    if (ph.length) consider(ph[0].distance, { point: ph[0].point, kind: 'prop' });
    const td = raycastTerrain(origin, dir, best ? best.distance : 250);
    if (td < Infinity) consider(td, { point: origin.clone().addScaledVector(dir, td), kind: 'ground' });
    return best;
  }

  resolveHit(hit, dir, origin) {
    if (!hit) return;
    const p = hit.point;
    if (hit.kind === 'ground') { this.particles.dirt(p); this.audio.impact(hit.distance); return; }
    if (hit.kind === 'prop') { this.particles.spark(p); this.particles.dirt(p, 0.3); return; }
    const obj = hit.object, ud = obj.userData;
    const enemy = ud.enemy;
    if (enemy && enemy.alive) {
      if (ud.part === 'satchel') { this.explode(p.clone(), 6, 9, enemy); this.score += 150; this.hud.popup('SATCHEL!'); return; }
      // Rupturing a flamethrower's fuel tanks.
      if (enemy.weapon === 'flamer' && (ud.part === 'torso' || ud.part.startsWith('uArm')) && Math.random() < 0.3) {
        const c = enemy.pos.clone(); c.y += 1;
        this.explode(c, 5, 9, enemy, true);
        this.score += 200; this.hud.popup('TANK RUPTURED!');
        return;
      }
      this.particles.blood(p, dir);
      const dmg = ud.part === 'head' ? 200 : ud.part === 'torso' ? 55 : 34;
      enemy.hp -= dmg;
      enemy.suppress += 1.2;
      this.audio.hitMarker();
      this.hud.hitMarker(enemy.hp <= 0);
      if (enemy.hp <= 0) {
        const head = ud.part === 'head';
        this.killEnemy(enemy, { part: ud.part, point: p, dir, impulse: head ? 30 : 45 });
        this.score += (head ? 150 : 100) + (enemy.officer ? 250 : 0) + (enemy.grenadier ? 50 : 0);
        if (head) { this.headshots++; this.hud.popup('HEADSHOT'); }
        else if (enemy.officer) this.hud.popup('OFFICER DOWN');
      } else if (/^(thigh|shin)/.test(ud.part) && !enemy.prone && Math.random() < 0.7) {
        // Leg wound: down they go, and they keep crawling.
        enemy.wounded = true; enemy.state = 'fall'; enemy.stateT = 0.45; enemy.jumpT = 0;
      } else if (!enemy.prone && Math.random() < 0.5) {
        enemy.state = 'crouch'; enemy.stateT = 0.6 + Math.random() * 0.6; // flinch
      }
      return;
    }
    // Ragdoll / corpse: blood and push the body around.
    this.particles.blood(p, dir);
    if (ud.body && ud.ragdoll && !ud.ragdoll.frozen) ud.ragdoll.applyImpulseAt(ud.body, _v.copy(dir).multiplyScalar(18), p);
  }

  suppressNear(origin, dir, dist) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      _v.copy(e.pos); _v.y += 0.9;
      const along = _v2.copy(_v).sub(origin).dot(dir);
      if (along < 0 || along > dist + 3) continue;
      const d2 = _v2.copy(origin).addScaledVector(dir, along).distanceToSquared(_v);
      if (d2 < 9) e.suppress += 0.25;
    }
  }

  killEnemy(e, { part, point, dir, impulse, explosion, burning }) {
    e.alive = false;
    this.kills++;
    const rd = new Ragdoll(e.rig, this.world, this.scene, this.bodyMat, e.vel);
    this.ragdolls.push(rd);
    if (burning || e.weapon === 'flamer') this.addFire(new THREE.Vector3(), 5 + Math.random() * 4, 0.55, 'fire', rd.B.torso && rd.meshes[0]);
    if (explosion) rd.explode(explosion.center, explosion.power);
    else {
      const body = rd.B[part] || rd.B.torso;
      // Slight upward component so they get knocked off their feet.
      rd.applyImpulseAt(body, _v.copy(dir).setY(dir.y + 0.15).multiplyScalar(impulse), point);
      // Legs keep running for a frame: a small backward kick at the shins makes them crumple.
      rd.B.shinL.applyImpulse(new CANNON.Vec3(e.vel.x * 2, 0, e.vel.z * 2));
      rd.B.shinR.applyImpulse(new CANNON.Vec3(e.vel.x * 2, 0, e.vel.z * 2));
    }
    // Cap persistent corpses.
    while (this.ragdolls.length > MAX_CORPSES) {
      const idx = this.ragdolls.findIndex((r) => r.frozen);
      const old = this.ragdolls.splice(idx >= 0 ? idx : 0, 1)[0];
      old.dispose();
    }
  }

  explode(pos, radius, power, source, incendiary = false) {
    const gh = heightAt(pos.x, pos.z);
    pos.y = Math.max(pos.y, gh);
    this.particles.explosion(pos, radius > 5 ? 1.2 : 1);
    scorch(pos.x, pos.z, radius * 0.7);
    if (incendiary) {
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 6;
        this.particles.flame.spawn(pos, { x: Math.cos(a) * s, y: 3 + Math.random() * 5, z: Math.sin(a) * s }, 0.2 + Math.random() * 0.2,
          Math.random() < 0.5 ? 0xff8a2a : 0xffc04a, 0.6 + Math.random() * 0.5);
      }
      this.addFire(new THREE.Vector3(pos.x, gh, pos.z), 10 + Math.random() * 6, 1.2);
    } else if (Math.random() < 0.4) {
      this.addFire(new THREE.Vector3(pos.x, gh, pos.z), 8 + Math.random() * 14, 0.5 + Math.random() * 0.5);
    }
    const pd = pos.distanceTo(this.playerPos);
    this.audio.explosion(pd, THREE.MathUtils.clamp((pos.x - this.playerPos.x) / 30, -1, 1));
    this.shake = Math.min(1.2, this.shake + Math.max(0, 1.5 - pd / 40));
    this.boomLight.position.set(pos.x, pos.y + 2, pos.z);
    this.boomLight.intensity = 60;
    if (source && source.alive) this.killEnemy(source, { explosion: { center: pos, power }, burning: incendiary });
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(pos);
      if (d < radius) { this.killEnemy(e, { explosion: { center: pos, power }, burning: incendiary }); this.score += 100; }
      else if (d < radius * 2) e.suppress += 3;
    }
    for (const r of this.ragdolls) {
      if (r.frozen) continue;
      if (r.B.torso.position.distanceTo(new CANNON.Vec3(pos.x, pos.y, pos.z)) < radius * 1.4) r.explode(pos, power * 0.7);
    }
    // Player damage (sandbags absorb some).
    if (pd < radius * 1.3) {
      const dmg = Math.round(42 * (1 - pd / (radius * 1.3)));
      if (dmg > 0) this.damage(dmg);
    }
  }

  damage(n, burn = false) {
    if (this.over) return;
    this.health = Math.max(0, this.health - n);
    if (!burn || Math.random() < 0.3) this.audio.hurt();
    this.hud.hurt(n, burn);
    this.shake = Math.min(1, this.shake + 0.2);
    if (this.health <= 0) this.gameOver();
  }

  gameOver() {
    this.over = true;
    this.firing = false;
    const best = Math.max(this.score, +(localStorage.getItem('mg_best') || 0));
    localStorage.setItem('mg_best', best);
    this.hud.gameOver(this, best);
  }

  // ------------------------------------------------------------ enemy AI
  updateEnemy(e, dt) {
    const toP = _v.set(this.playerPos.x - e.pos.x, 0, this.playerPos.z - e.pos.z);
    const dist = toP.length();
    toP.normalize();
    e.suppress = Math.max(0, e.suppress - dt * 0.8);
    e.stateT -= dt;
    if (e.jumpT > 0) {
      e.jumpT -= dt;
      if (e.jumpT <= 0) this.enemySound(e, 'land', dist);
    }

    // Heavy fire: duck, or throw themselves flat and crawl.
    if (e.suppress > 2.2 && (e.state === 'advance' || e.state === 'aim' || e.state === 'kneel')) {
      if (Math.random() < 0.5) { e.state = 'crouch'; e.stateT = 1.2 + Math.random() * 1.5; }
      else { e.state = 'fall'; e.stateT = 0.45; }
    }
    let pose = 'run', moveSpeed = 0, rate = 12;
    const ranged = e.weapon !== 'flamer';
    switch (e.state) {
      case 'advance': {
        pose = e.jumpT > 0 ? 'jump' : 'run';
        moveSpeed = e.speed * (e.jumpT > 0 ? 1.1 : 1);
        // Vault the barbed-wire lines, hop shell holes now and then.
        for (const wz of WIRE_LINES) {
          if (!e.jumped.includes(wz) && e.pos.z > wz - 2.2 && e.pos.z < wz) { e.jumped.push(wz); this.startJump(e, dist); }
        }
        if (e.jumpT <= 0 && Math.random() < dt * 0.07) this.startJump(e, dist);
        if (e.jumpT <= 0 && Math.random() < dt * 0.02) { e.state = 'fall'; e.stateT = 0.5; break; } // tripped
        if (e.grenadier && dist < 24 && !e.thrown) { e.state = 'throw'; e.throwT = 0; break; }
        if (!ranged) {
          if (dist < e.flameRange) { e.state = 'flame'; e.flameT = 2.2; e.flameOn = true; }
          break;
        }
        if (dist < 5.5) { e.state = 'aim'; e.stateT = 1.0; break; }
        if (e.stateT <= 0) {
          const r = Math.random();
          if (dist < 95 && r < (e.grenadier ? 0.25 : 0.6)) {
            // Stand, kneel, or go prone to shoot.
            const r2 = Math.random();
            if (r2 < 0.4) e.state = 'aim';
            else if (r2 < 0.85) e.state = 'kneel';
            else { e.state = 'fall'; e.stateT = 0.45; break; }
            e.stateT = 1.4 + Math.random() * 1.8; e.fireT = 0.6 + Math.random() * 0.5;
          } else if (dist < 45 && r < 0.75) { e.state = 'fall'; e.stateT = 0.45; } // crawl the last stretch
          else e.stateT = 2 + Math.random() * 3;
        }
        break;
      }
      case 'aim': case 'kneel': {
        pose = e.state;
        e.fireT -= dt;
        if (e.fireT <= 0) { this.enemyShoot(e, dist); e.fireT = e.weapon === 'smg' ? 1.4 + Math.random() : dist < 6 ? 0.9 : 1.3 + Math.random(); }
        if (e.stateT <= 0 && dist >= 5.5) { e.state = 'advance'; e.stateT = 2.5 + Math.random() * 3; }
        break;
      }
      case 'crouch': {
        pose = 'crouch';
        if (e.stateT <= 0) { e.state = 'advance'; e.stateT = 1.5 + Math.random() * 2; }
        break;
      }
      case 'fall': {
        // Dive forward onto the ground, sliding to a stop.
        pose = 'prone'; rate = 9;
        moveSpeed = e.speed * Math.max(0, e.stateT / 0.5) * 0.9;
        if (e.stateT <= 0) {
          e.state = 'prone';
          this.enemySound(e, 'bodyDrop', dist);
          e.stateT = e.wounded ? Infinity : 2 + Math.random() * 3.5;
          e.fireT = 1 + Math.random() * 2;
        }
        break;
      }
      case 'prone': {
        rate = 8;
        if (e.proneFire > 0) {
          pose = 'proneAim'; e.proneFire -= dt;
          if (e.proneFire < 0.6 && !e.proneShot) { e.proneShot = true; this.enemyShoot(e, dist); }
        } else {
          pose = 'crawl';
          moveSpeed = dist > 4 ? (e.wounded ? 0.35 : 0.7) : 0;
          e.phase += dt * 4.5;
          // One scrape per elbow pull (every half crawl cycle).
          const step = Math.floor(e.phase / Math.PI);
          if (moveSpeed > 0 && step !== e.crawlStep) { e.crawlStep = step; this.enemySound(e, 'crawl', dist); }
          e.fireT -= dt;
          if (ranged && e.fireT <= 0 && dist < 90) { e.proneFire = 1.4; e.proneShot = false; e.fireT = 2.5 + Math.random() * 2; }
        }
        if (e.stateT <= 0 && e.proneFire <= 0) { e.state = 'getup'; e.stateT = 0.6; }
        break;
      }
      case 'getup': {
        pose = 'crouch'; rate = 7;
        if (e.stateT <= 0) { e.state = 'advance'; e.stateT = 2 + Math.random() * 2; }
        break;
      }
      case 'throw': {
        pose = 'throw';
        e.throwT += dt * 1.6;
        if (e.throwT >= 0.7 && !e.thrown) { e.thrown = true; this.throwGrenade(e); }
        if (e.throwT >= 1) { e.state = 'advance'; e.stateT = 3; e.lane += (Math.random() - 0.5) * 30; }
        break;
      }
      case 'flame': {
        pose = 'flame';
        // Walk in closer between bursts.
        moveSpeed = !e.flameOn && dist > 8 ? e.speed * 0.5 : 0;
        if (!e.flameOn) pose = moveSpeed ? 'run' : 'flame';
        e.flameT -= dt;
        if (e.flameT <= 0) { e.flameOn = !e.flameOn; e.flameT = e.flameOn ? 2.2 + Math.random() : 1.2 + Math.random(); }
        if (e.flameOn && dist < e.flameRange + 3) this.sprayFlame(e, dist, dt);
        if (dist > e.flameRange + 4) e.state = 'advance';
        break;
      }
    }
    if (e.rig.pilot) e.rig.pilot.scale.setScalar(0.7 + Math.random() * 0.6);

    // Movement: head toward the nest along a personal lane, zig-zagging.
    e.zigT -= dt;
    if (e.zigT <= 0) { e.zig = (Math.random() - 0.5) * 1.4; e.zigT = 1 + Math.random() * 2; }
    const laneX = e.lane * THREE.MathUtils.clamp((-e.pos.z - 6) / 120, 0, 1);
    const tgt = _v2.set(laneX - e.pos.x, 0, this.playerPos.z - 3 - e.pos.z).normalize();
    if (pose === 'run') { tgt.x += e.zig * 0.5; tgt.normalize(); }
    // Slow down on uphill slopes.
    const ahead = heightAt(e.pos.x + tgt.x, e.pos.z + tgt.z) - heightAt(e.pos.x, e.pos.z);
    const slope = THREE.MathUtils.clamp(1 - ahead * 0.8, 0.55, 1.15);
    e.vel.set(tgt.x * moveSpeed * slope, 0, tgt.z * moveSpeed * slope);
    if (dist < 4 && moveSpeed) e.vel.set(0, 0, 0);
    e.pos.addScaledVector(e.vel, dt);
    e.pos.y = heightAt(e.pos.x, e.pos.z);
    if (pose === 'run' || pose === 'jump') e.phase += dt * moveSpeed * 2.4;
    const jumpY = e.jumpT > 0 ? Math.sin(Math.PI * (1 - e.jumpT / JUMP_TIME)) * 0.65 : 0;
    if (e.jumpT > 0) e.vel.y = Math.cos(Math.PI * (1 - e.jumpT / JUMP_TIME)) * 3.7;

    // Face movement while moving, the player otherwise.
    const face = moveSpeed > 0.2 ? Math.atan2(e.vel.x, e.vel.z) : Math.atan2(toP.x, toP.z);
    let dy = face - e.rig.root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    e.rig.root.rotation.y += dy * Math.min(1, dt * 8);
    e.rig.root.position.set(e.pos.x, e.pos.y + jumpY, e.pos.z);
    animateSoldier(e.rig, pose, e.phase, Math.min(1, dt * rate), e.throwT);
    e.prone = pose === 'prone' || pose === 'crawl' || pose === 'proneAim';
  }

  startJump(e, dist) {
    e.jumpT = JUMP_TIME;
    this.enemySound(e, 'jump', dist);
  }

  /** Positional enemy movement sound: quiet with distance, panned relative to where the gun points. */
  enemySound(e, kind, dist) {
    const v = Math.pow(THREE.MathUtils.clamp(1 - dist / 45, 0, 1), 1.5);
    if (v < 0.03 || this.over) return;
    const dx = e.pos.x - this.playerPos.x, dz = e.pos.z - this.playerPos.z;
    const len = Math.hypot(dx, dz) || 1;
    const pan = THREE.MathUtils.clamp((dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) / len, -1, 1);
    if (kind === 'crawl') this.audio.crawl(v, pan, e.wounded);
    else this.audio[kind](v, pan);
  }

  sprayFlame(e, dist, dt) {
    e.rig.muzzle.getWorldPosition(_v2);
    const target = _v.set(this.playerPos.x + (Math.random() - 0.5) * 2, this.playerPos.y - 0.45 + Math.random() * 0.4, this.playerPos.z - 2.3);
    e.flameAcc += dt * 55;
    while (e.flameAcc >= 1) { e.flameAcc--; this.particles.flameJet(_v2, target); }
    e.flameSnd -= dt;
    if (e.flameSnd <= 0) { e.flameSnd = 0.14; this.audio.flame(dist); }
    this.flameGlow = Math.max(this.flameGlow, 1 - dist / 25);
    if (dist < e.flameRange + 1) {
      e.burnAcc += dt * 20 * THREE.MathUtils.clamp(1.3 - dist / 18, 0.3, 1);
      if (e.burnAcc >= 4) { e.burnAcc -= 4; this.damage(4, true); }
      // Flames catch on the parapet.
      if (Math.random() < dt * 0.8) {
        const a = Math.PI + (Math.random() - 0.5) * 1.6;
        this.addFire(new THREE.Vector3(Math.sin(a) * 1.8, heightAt(0, 0) + 0.3, Math.cos(a) * 1.8 - 0.2), 3 + Math.random() * 3, 0.6);
      }
    }
  }

  enemyShoot(e, dist, burst = 0) {
    if (e.weapon === 'smg' && burst === 0) {
      // Short bursts; only dangerous up close.
      const n = 3 + ((Math.random() * 3) | 0);
      for (let i = 1; i < n; i++) setTimeout(() => { if (e.alive && !this.over) this.enemyShoot(e, dist, i); }, i * 90);
    }
    e.rig.muzzle.getWorldPosition(_v2);
    this.particles.fire.spawn(_v2, { x: 0, y: 0, z: 0 }, 0.12, 0xffd27a, 0.06);
    this.particles.smoke.spawn(_v2, { x: 0, y: 0.4, z: 0 }, 0.15, 0x9a9a92, 0.8);
    this.audio.rifle(dist, THREE.MathUtils.clamp((e.pos.x - this.playerPos.x) / 40, -1, 1));
    let p = (0.1 + this.wave * 0.012) * THREE.MathUtils.clamp(1.2 - dist / 120, 0.15, 1.2);
    if (dist < 8) p = 0.65;
    if (e.weapon === 'smg') p *= THREE.MathUtils.clamp(1.4 - dist / 45, 0.08, 1) * 0.5;
    if (e.state === 'kneel' || e.prone) p *= 1.15;
    if (e.suppress > 1) p *= 0.4;
    const delay = dist / 700;
    setTimeout(() => {
      if (this.over) return;
      if (Math.random() < p) this.damage(6 + Math.round(Math.random() * 6));
      else {
        if (Math.random() < 0.35) this.audio.whiz();
        // Bullet kicks dirt off the parapet.
        const a = Math.PI + (Math.random() - 0.5) * 2;
        this.particles.dirt(new THREE.Vector3(Math.sin(a) * 1.6, heightAt(0, 0) + 0.7 + Math.random() * 0.3, Math.cos(a) * 1.6));
      }
    }, delay * 1000);
  }

  throwGrenade(e) {
    e.rig.R.el.getWorldPosition(_v2);
    const tgt = new THREE.Vector3(this.playerPos.x + (Math.random() - 0.5) * 5, 0, this.playerPos.z - 1.5 - Math.random() * 4);
    tgt.y = heightAt(tgt.x, tgt.z);
    const T = 1.1 + Math.random() * 0.3;
    const vel = new THREE.Vector3((tgt.x - _v2.x) / T, (tgt.y - _v2.y + 0.5 * 9.8 * T * T) / T, (tgt.z - _v2.z) / T);
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.position.copy(_v2);
    this.scene.add(mesh);
    this.grenades.push({ mesh, vel, fuse: T + 0.6 + Math.random() * 0.4, landed: false });
  }

  // ------------------------------------------------------------ main update
  update(dt) {
    if (this.over) dt *= 0.35;
    this.time += dt;

    // Wave flow
    if (!this.over) {
      if (this.inBreak) {
        this.breakTimer -= dt;
        if (this.breakTimer <= 0) this.startWave();
      } else {
        this.spawnTimer -= dt;
        const alive = this.enemies.filter((e) => e.alive).length;
        const maxAlive = Math.min(6 + this.wave * 2, 22);
        if (this.toSpawn > 0 && this.spawnTimer <= 0 && alive < maxAlive) {
          this.spawnEnemy(); this.toSpawn--;
          this.spawnTimer = Math.max(0.35, 2.0 - this.wave * 0.14) * (0.5 + Math.random());
        }
        if (this.toSpawn === 0 && alive === 0) {
          this.inBreak = true; this.breakTimer = 7;
          this.health = Math.min(100, this.health + 25);
          this.arty++;
          this.score += 500 * this.wave;
          this.hud.banner(`WAVE ${this.wave} REPELLED`, 3);
        }
      }
    }

    // Gun: cooling, reload, firing
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) { this.reloading = 0; this.ammo = BELT; }
    }
    this.heat = Math.max(0, this.heat - COOL_RATE * dt * (this.firing ? 0.35 : 1));
    if (this.overheated && this.heat < 0.4) this.overheated = false;
    const canFire = this.firing && !this.over && this.reloading === 0 && !this.overheated && this.ammo > 0;
    if (canFire) {
      this.fireAcc += dt * FIRE_RATE;
      while (this.fireAcc >= 1) { this.fireAcc -= 1; this.fireShot(); if (this.ammo <= 0) { this.reload(); break; } }
    } else {
      this.fireAcc = Math.min(this.fireAcc, 1);
      this.sustained = Math.max(0, this.sustained - dt * 1.5);
      if (this.firing && this.ammo <= 0 && this.reloading === 0) this.reload();
    }

    // Gun visuals
    const g = this.gun;
    g.light.intensity *= 0.5;
    if (g.light.intensity < 0.5) { g.light.intensity = 0; g.flash.visible = false; }
    // Integrate recoil springs (stiff, well damped) so each shot is a sharp kick.
    const r = this.rec;
    // Fixed small substeps keep the stiff springs stable at any frame rate.
    const steps = Math.ceil(dt / (1 / 240)), h = dt / steps;
    const spring = (x, v, k, c) => { for (let i = 0; i < steps; i++) { v += (-k * x - c * v) * h; x += v * h; } return [x, v]; };
    [r.z, r.vz] = spring(r.z, r.vz, 700, 32);
    [r.x, r.vx] = spring(r.x, r.vx, 420, 24);
    [r.y, r.vy] = spring(r.y, r.vy, 380, 22);
    [r.r, r.vr] = spring(r.r, r.vr, 300, 20);
    r.bolt = Math.max(0, r.bolt - dt * FIRE_RATE * 1.6);
    this.gunPos.lerpVectors(this.gunBase, this.gunAds, this.zoomT);
    const buzz = canFire ? 0.0025 : 0; // vibration while firing
    g.group.position.set(
      this.gunPos.x + (Math.random() - 0.5) * buzz,
      this.gunPos.y + r.x * 0.06 + (Math.random() - 0.5) * buzz,
      this.gunPos.z + r.z * 0.045);
    g.group.rotation.x = r.x * 0.06;
    g.group.rotation.y = Math.atan2(this.gunPos.x, 60) + r.y * 0.03; // barrel converges on the crosshair ~60 m out
    g.group.rotation.z = r.r * 0.03;
    g.bolt.position.z = -0.12 + Math.sin(Math.min(1, r.bolt) * Math.PI) * 0.06;
    g.heatMat.emissive.setRGB(this.heat * 0.9, this.heat * 0.18, 0);
    // Reload animation: dip and roll the gun.
    const rl = this.reloading > 0 ? Math.sin((1 - this.reloading / RELOAD_TIME) * Math.PI) : 0;
    g.group.rotation.z += rl * 0.35; g.group.position.y -= rl * 0.08;
    // Camera takes a little of the kick.
    this.camera.rotation.x = r.x * 0.012;

    // Belt: slides toward the feed after each shot, swings with gun movement.
    this.beltFeed = Math.max(0, this.beltFeed - dt * FIRE_RATE * 1.8);
    const yawVel = (this.yaw - this.lastYaw) / Math.max(dt, 1e-3);
    this.lastYaw = this.yaw;
    const bs = this.beltSway, bv = this.beltSwayV;
    bv.x += (-bs.x * 60 - bv.x * 3 + yawVel * 1.2 + r.vr * 0.4) * dt;
    bv.y += (-bs.y * 60 - bv.y * 3 + r.vz * 1.5) * dt;
    bs.x = THREE.MathUtils.clamp(bs.x + bv.x * dt, -0.08, 0.08);
    bs.y = THREE.MathUtils.clamp(bs.y + bv.y * dt, -0.06, 0.06);
    const beltAmmo = this.reloading > 0 ? (this.reloading < RELOAD_TIME * 0.35 ? BELT : 0) : this.ammo;
    if (this.reloading > 0 && this.reloading < RELOAD_TIME * 0.35 && !this.beltLoaded) { this.beltLoaded = true; this.beltFeed = 12; }
    if (this.reloading === 0) this.beltLoaded = false;
    g.updateBelt(this.beltFeed, bs, beltAmmo, canFire ? 0.006 : 0);

    // Hot barrel smokes, heavily when overheated, and keeps smoking as it cools.
    if (this.heat > 0.22) {
      this.heatSmokeAcc += dt * (this.heat - 0.2) * (this.overheated ? 70 : 32);
      while (this.heatSmokeAcc >= 1) {
        this.heatSmokeAcc--;
        g.vents[(Math.random() * g.vents.length) | 0].getWorldPosition(_v);
        this.particles.heatSmoke(_v, this.heat);
      }
    }
    this.zoomT += ((this.zoom ? 1 : 0) - this.zoomT) * Math.min(1, dt * 10);
    const fov = THREE.MathUtils.lerp(this.baseFov, 32, this.zoomT);
    if (Math.abs(fov - this.camera.fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.yawObj.rotation.y = this.yaw;
    this.pitchObj.rotation.x = this.pitch;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const s = this.shake * 0.03;
    this.camera.position.set(this.camBase.x + (Math.random() - 0.5) * s, this.camBase.y + (Math.random() - 0.5) * s, this.camBase.z);

    // Battlefield: wind veers slowly, fires burn, smoke screens, horizon flashes.
    this.wind.set(Math.cos(this.time * 0.03) * 1.2, 0, 0.3 + Math.sin(this.time * 0.05) * 0.3);
    this.updateFires(dt);
    this.flameLight.intensity = this.flameGlow * (25 + Math.random() * 15);
    this.flameGlow = Math.max(0, this.flameGlow - dt * 3);
    this.hud.burn(this.flameGlow);
    this.horizonT -= dt;
    if (this.horizonT <= 0) {
      this.horizonT = 0.8 + Math.random() * 3;
      const x = (Math.random() - 0.5) * 300, z = -215 - Math.random() * 15;
      this.horizonFlash.position.set(x, heightAt(x, z) + 2 + Math.random() * 4, z);
      this.horizonFlash.scale.setScalar(4 + Math.random() * 7);
      this.horizonFlash.visible = true; this.horizonFlashT = 0.12 + Math.random() * 0.1;
      if (Math.random() < 0.4) this.audio.explosion(230, x / 150);
    }
    if (this.horizonFlashT > 0 && (this.horizonFlashT -= dt) <= 0) this.horizonFlash.visible = false;
    if (!this.inBreak && this.wave >= 2) {
      this.screenT -= dt;
      if (this.screenT <= 0) { this.screenT = 35 + Math.random() * 30; this.smokeScreen(); }
    }

    // Tracers
    for (const t of this.tracers) {
      if (!t.active) continue;
      t.t += dt * 420;
      if (t.t >= t.len) { t.active = false; t.mesh.visible = false; continue; }
      t.mesh.position.lerpVectors(t.from, t.to, Math.min(1, (t.t + 1.3) / t.len));
      t.mesh.lookAt(t.to);
    }

    // Enemies
    for (const e of this.enemies) if (e.alive) this.updateEnemy(e, dt);
    this.enemies = this.enemies.filter((e) => e.alive);

    // Grenades
    for (const gr of this.grenades) {
      gr.fuse -= dt;
      if (!gr.landed) {
        gr.vel.y -= 9.8 * dt;
        gr.mesh.position.addScaledVector(gr.vel, dt);
        gr.mesh.rotation.x += dt * 12;
        const gh = heightAt(gr.mesh.position.x, gr.mesh.position.z);
        // Parapet stops grenades a little short of the gun.
        const rr = Math.hypot(gr.mesh.position.x, gr.mesh.position.z);
        if (gr.mesh.position.y < gh + 0.05 || (rr < 1.7 && gr.mesh.position.y < gh + 0.8)) {
          gr.landed = true; gr.mesh.position.y = Math.max(gh + 0.05, gr.mesh.position.y);
        }
      }
      if (gr.fuse <= 0) { this.scene.remove(gr.mesh); this.explode(gr.mesh.position.clone(), 4.5, 7); }
    }
    this.grenades = this.grenades.filter((g2) => g2.fuse > 0);

    // Artillery: support shells and ambient enemy barrage in no-man's land.
    for (const sh of this.shells) {
      sh.t -= dt;
      if (sh.t <= 0) this.explode(new THREE.Vector3(sh.pos.x, heightAt(sh.pos.x, sh.pos.z), sh.pos.z), 7, 11);
    }
    this.shells = this.shells.filter((sh) => sh.t > 0);
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0 && !this.over) {
      this.ambientTimer = 3.5 + Math.random() * 6;
      const x = (Math.random() - 0.5) * 140, z = -45 - Math.random() * 110;
      this.explode(new THREE.Vector3(x, heightAt(x, z), z), 5.5, 10);
    }

    this.boomLight.intensity *= Math.pow(0.02, dt);

    // Physics
    this.world.step(1 / 60, dt, 4);
    for (const r of this.ragdolls) r.update(dt);
    this.particles.update(dt);
    this.env.update(this.time);
    this.hud.update(this);
  }

  render() { this.renderer.render(this.scene, this.camera); }
  resize(w, h) { this.camera.aspect = w / h; this.baseFov = w / h < 1.4 ? 78 : 68; this.camera.fov = THREE.MathUtils.lerp(this.baseFov, 32, this.zoomT || 0); this.camera.updateProjectionMatrix(); }
}
