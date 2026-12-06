import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTerrain, heightAt, raycastTerrain } from './terrain.js';
import { createEnvironment } from './environment.js';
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
    this.particles = new Particles(this.scene);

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
    this.shake = 0; this.recoil = 0;
    this.wave = 0; this.kills = 0; this.score = 0; this.headshots = 0;
    this.toSpawn = 0; this.spawnTimer = 0; this.breakTimer = 3; this.inBreak = true;
    this.arty = 1; this.ambientTimer = 8;
    this.time = 0; this.over = false;
    this.firing = false; this.zoom = false; this.zoomT = 0;
    this.hud.update(this);
  }

  // ------------------------------------------------------------ input hooks
  aim(dx, dy) {
    const fovScale = this.camera.fov / 68; // finer aim when zoomed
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
    this.audio.whistleBlow();
  }

  spawnEnemy() {
    const grenadier = this.wave >= 2 && Math.random() < Math.min(0.35, 0.12 + this.wave * 0.025);
    const officer = !grenadier && this.officerPending && Math.random() < 0.3;
    if (officer) this.officerPending = false;
    const rig = buildSoldier({ grenadier, officer });
    const x = (Math.random() - 0.5) * 100, z = -88 - Math.random() * 25;
    const e = {
      rig, grenadier, officer, alive: true,
      pos: new THREE.Vector3(x, heightAt(x, z), z), vel: new THREE.Vector3(),
      hp: officer ? 140 : 100,
      speed: (3.0 + Math.random() * 1.2 + this.wave * 0.08) * (grenadier ? 1.15 : 1),
      state: 'advance', stateT: 2 + Math.random() * 4, phase: Math.random() * 6,
      lane: x * 0.25 + (Math.random() - 0.5) * 20, zig: 0, zigT: 0,
      suppress: 0, fireT: 0, thrown: false, throwT: 0, blend: 1,
    };
    for (const m of rig.hitMeshes) m.userData.enemy = e;
    rig.root.position.copy(e.pos);
    this.scene.add(rig.root);
    this.enemies.push(e);
    if (officer) this.audio.whistleBlow();
  }

  // ------------------------------------------------------------ shooting
  fireShot() {
    this.ammo--; this.shotCount++;
    this.heat = Math.min(1, this.heat + HEAT_PER_SHOT);
    if (this.heat >= 1 && !this.overheated) { this.overheated = true; this.audio.overheat(); this.hud.banner('BARREL OVERHEATED', 1.2); }
    this.sustained = Math.min(1, this.sustained + 0.06);
    this.audio.mgShot();
    this.recoil = Math.min(this.recoil + 0.35, 1);
    this.shake = Math.min(this.shake + 0.05, 0.4);
    // Recoil kick on the aim itself.
    this.pitch = Math.min(PITCH_MAX, this.pitch + 0.0035 + Math.random() * 0.002);
    this.yaw += (Math.random() - 0.5) * 0.004;

    const g = this.gun;
    g.flash.visible = true; g.flash.rotation.z = Math.random() * 6; g.flash.scale.setScalar(0.8 + Math.random() * 0.6);
    g.light.intensity = 6;
    // Spent casing
    g.ejector.getWorldPosition(_v);
    this.yawObj.updateMatrixWorld();
    _v2.set(1.5 + Math.random(), 1.2 + Math.random(), 0.3).applyQuaternion(this.yawObj.quaternion);
    this.particles.casing(_v, _v2);

    // Hitscan from crosshair with spread from heat and sustained fire.
    const spread = 0.004 + this.sustained * 0.008 + this.heat * 0.012;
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
      _v.copy(e.pos); _v.y += 0.9;
      const along = _v2.copy(_v).sub(origin).dot(dir);
      if (along < 0) continue;
      const closest = _v2.copy(origin).addScaledVector(dir, along);
      if (closest.distanceToSquared(_v) < 1.6) meshes.push(...e.rig.hitMeshes);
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
      } else if (Math.random() < 0.5) {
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

  killEnemy(e, { part, point, dir, impulse, explosion }) {
    e.alive = false;
    this.kills++;
    const rd = new Ragdoll(e.rig, this.world, this.scene, this.bodyMat, e.vel);
    this.ragdolls.push(rd);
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

  explode(pos, radius, power, source) {
    pos.y = Math.max(pos.y, heightAt(pos.x, pos.z));
    this.particles.explosion(pos, radius > 5 ? 1.2 : 1);
    const pd = pos.distanceTo(this.playerPos);
    this.audio.explosion(pd, THREE.MathUtils.clamp((pos.x - this.playerPos.x) / 30, -1, 1));
    this.shake = Math.min(1.2, this.shake + Math.max(0, 1.5 - pd / 40));
    this.boomLight.position.set(pos.x, pos.y + 2, pos.z);
    this.boomLight.intensity = 60;
    if (source && source.alive) this.killEnemy(source, { explosion: { center: pos, power } });
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(pos);
      if (d < radius) { this.killEnemy(e, { explosion: { center: pos, power } }); this.score += 100; }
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

  damage(n) {
    if (this.over) return;
    this.health = Math.max(0, this.health - n);
    this.audio.hurt();
    this.hud.hurt(n);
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

    if (e.suppress > 2.2 && e.state !== 'crouch' && e.state !== 'throw') {
      e.state = 'crouch'; e.stateT = 1.2 + Math.random() * 1.5;
    }
    let pose = 'run', moveSpeed = 0;
    switch (e.state) {
      case 'advance': {
        pose = 'run'; moveSpeed = e.speed;
        if (e.grenadier && dist < 24 && !e.thrown) { e.state = 'throw'; e.throwT = 0; break; }
        if (dist < 5.5) { e.state = 'aim'; e.stateT = 1.0; break; }
        if (e.stateT <= 0) {
          if (dist < 95 && Math.random() < (e.grenadier ? 0.25 : 0.55)) { e.state = 'aim'; e.stateT = 1.4 + Math.random() * 1.8; e.fireT = 0.6 + Math.random() * 0.5; }
          else e.stateT = 2 + Math.random() * 3;
        }
        break;
      }
      case 'aim': {
        pose = 'aim';
        e.fireT -= dt;
        if (e.fireT <= 0) { this.enemyShoot(e, dist); e.fireT = dist < 6 ? 0.9 : 1.3 + Math.random(); }
        if (e.stateT <= 0 && dist >= 5.5) { e.state = 'advance'; e.stateT = 2.5 + Math.random() * 3; }
        break;
      }
      case 'crouch': {
        pose = 'crouch';
        if (e.stateT <= 0) { e.state = 'advance'; e.stateT = 1.5 + Math.random() * 2; }
        break;
      }
      case 'throw': {
        pose = 'throw';
        e.throwT += dt * 1.6;
        if (e.throwT >= 0.7 && !e.thrown) { e.thrown = true; this.throwGrenade(e); }
        if (e.throwT >= 1) { e.state = 'advance'; e.stateT = 3; e.lane += (Math.random() - 0.5) * 30; }
        break;
      }
    }

    // Movement: head toward the nest along a personal lane, zig-zagging.
    e.zigT -= dt;
    if (e.zigT <= 0) { e.zig = (Math.random() - 0.5) * 1.4; e.zigT = 1 + Math.random() * 2; }
    const laneX = e.lane * THREE.MathUtils.clamp((-e.pos.z - 6) / 120, 0, 1);
    const tgt = _v2.set(laneX - e.pos.x, 0, this.playerPos.z - 3 - e.pos.z).normalize();
    tgt.x += e.zig * 0.5; tgt.normalize();
    // Slow down on uphill slopes.
    const ahead = heightAt(e.pos.x + tgt.x, e.pos.z + tgt.z) - heightAt(e.pos.x, e.pos.z);
    const slope = THREE.MathUtils.clamp(1 - ahead * 0.8, 0.55, 1.15);
    e.vel.set(tgt.x * moveSpeed * slope, 0, tgt.z * moveSpeed * slope);
    if (dist < 4 && moveSpeed) e.vel.set(0, 0, 0);
    e.pos.addScaledVector(e.vel, dt);
    e.pos.y = heightAt(e.pos.x, e.pos.z);
    e.phase += dt * moveSpeed * 2.4;

    // Face movement while running, the player otherwise.
    const face = moveSpeed > 0 ? Math.atan2(e.vel.x, e.vel.z) : Math.atan2(toP.x, toP.z);
    let dy = face - e.rig.root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    e.rig.root.rotation.y += dy * Math.min(1, dt * 8);
    e.rig.root.position.copy(e.pos);
    animateSoldier(e.rig, pose, e.phase, Math.min(1, dt * 12), e.throwT);
  }

  enemyShoot(e, dist) {
    e.rig.muzzle.getWorldPosition(_v2);
    this.particles.fire.spawn(_v2, { x: 0, y: 0, z: 0 }, 0.12, 0xffd27a, 0.06);
    this.particles.smoke.spawn(_v2, { x: 0, y: 0.4, z: 0 }, 0.15, 0x9a9a92, 0.8);
    this.audio.rifle(dist, THREE.MathUtils.clamp((e.pos.x - this.playerPos.x) / 40, -1, 1));
    let p = (0.1 + this.wave * 0.012) * THREE.MathUtils.clamp(1.2 - dist / 120, 0.15, 1.2);
    if (dist < 8) p = 0.65;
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
    g.light.intensity *= 0.6;
    if (g.light.intensity < 0.3) { g.light.intensity = 0; g.flash.visible = false; }
    this.recoil = Math.max(0, this.recoil - dt * 8);
    this.gunPos.lerpVectors(this.gunBase, this.gunAds, this.zoomT);
    g.group.position.set(this.gunPos.x, this.gunPos.y, this.gunPos.z + this.recoil * 0.035);
    g.group.rotation.x = this.recoil * 0.015;
    g.heatMat.emissive.setRGB(this.heat * 0.9, this.heat * 0.18, 0);
    g.belt.visible = this.ammo > 0 && this.reloading === 0;
    // Reload animation: dip the gun.
    const rl = this.reloading > 0 ? Math.sin((1 - this.reloading / RELOAD_TIME) * Math.PI) : 0;
    g.group.rotation.z = rl * 0.35; g.group.position.y -= rl * 0.08;
    // Converge the barrel on the crosshair ~60 m out.
    g.group.rotation.y = Math.atan2(this.gunPos.x, 60);

    this.zoomT += ((this.zoom ? 1 : 0) - this.zoomT) * Math.min(1, dt * 10);
    const fov = THREE.MathUtils.lerp(this.baseFov, 32, this.zoomT);
    if (Math.abs(fov - this.camera.fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.yawObj.rotation.y = this.yaw;
    this.pitchObj.rotation.x = this.pitch;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const s = this.shake * 0.03;
    this.camera.position.set(this.camBase.x + (Math.random() - 0.5) * s, this.camBase.y + (Math.random() - 0.5) * s, this.camBase.z);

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
      this.ambientTimer = 5 + Math.random() * 9;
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
