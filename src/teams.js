import * as THREE from 'three';
import { heightAt } from './terrain.js';

// Enemy support teams that set up out in the field: snipers and machine-gun nests.
// A team owns its members (soldiers with `e.team`), runs them to their posts, and once they are
// in place (state 'mortarCrew' in the soldier AI) does the shooting itself.

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;

const scopeGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6).rotateX(Math.PI / 2);
const scopeMat = new THREE.MeshLambertMaterial({ color: 0x1a1a18, flatShading: true });

// Scope glint: a hard four-point star drawn once, shown as a screen-sized sprite.
let glintTex = null;
function glintTexture() {
  if (glintTex) return glintTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,250,220,0.9)'); g.addColorStop(1, 'rgba(255,240,200,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = 'rgba(255,255,240,0.9)';
  x.fillRect(30, 2, 4, 60); x.fillRect(2, 30, 60, 4);
  glintTex = new THREE.CanvasTexture(c);
  return glintTex;
}

function aliveMembers(t) { return t.members.filter((e) => e.alive && e.team === t); }
function angleTo(from, to) { return Math.atan2(to.x - from.x, to.z - from.z); }

/** Sniper and spotter: hide far out, show a glint while aiming, then one well-placed shot. */
export class SniperTeam {
  constructor(game) {
    this.game = game; this.kind = 'sniper';
    this.target = game.pickStation(new THREE.Vector3((Math.random() - 0.5) * 60, 0, 0), 20);
    this.members = []; this.deployed = false; this.withdrawn = false; this.done = false;
    this.aimT = 4 + Math.random() * 3; this.glintT = 0; this.duckT = 0; this.revealT = 0;
    this.shots = 0; this.shotsHere = 0; this.streak = 0; this.aimSt = null; this.announced = false;
    this.spot = new THREE.Vector3();
    this.pickSpot(clamp(this.target.pos.x + (Math.random() - 0.5) * 70, -70, 70), -94 - Math.random() * 24);
    this.glint = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glintTexture(), color: 0xfff6d8, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: false, fog: false, sizeAttenuation: false,
    }));
    this.glint.visible = false; this.glint.renderOrder = 5;
    game.scene.add(this.glint);
    ['sniper', 'spotter'].forEach((role, i) => {
      const e = game.spawnEnemy({ weapon: 'rifle', archetype: 'veteran', x: this.spot.x + (i - 0.5) * 3, z: -112 - Math.random() * 4 });
      e.team = this; e.teamRole = role; e.post = this.posts[i]; e.target = this.target;
      e.state = 'mortarRun'; e.loadT = 0; e.bounty = role === 'sniper' ? 250 : 100;
      if (role === 'sniper') { const s = new THREE.Mesh(scopeGeo, scopeMat); s.position.set(0, 0.1, 0.32); e.rig.rifle.add(s); }
      this.members.push(e);
    });
  }

  pickSpot(x, z) {
    this.spot.set(x, heightAt(x, z), z);
    const a = angleTo(this.spot, this.target.pos);
    const side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    this.posts = [this.spot.clone(), this.spot.clone().addScaledVector(side, 1.3).add(new THREE.Vector3(-Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5))];
    for (const p of this.posts) p.y = heightAt(p.x, p.z);
  }

  /** Crawl to a new hide after a few shots, or after the hide has been raked with fire. */
  relocate() {
    const dir = Math.random() < 0.5 ? -1 : 1;
    this.pickSpot(clamp(this.spot.x + dir * (8 + Math.random() * 8), -75, 75), clamp(this.spot.z + (Math.random() - 0.5) * 8, -122, -88));
    this.deployed = false; this.shotsHere = 0; this.glintT = 0; this.aimT = 3 + Math.random() * 3;
    for (const e of aliveMembers(this)) {
      e.post = this.posts[e.teamRole === 'sniper' ? 0 : 1];
      e.state = 'mortarRun';
    }
  }

  pose(e) {
    if (e.teamRole === 'sniper' && this.duckT > 0) return 'prone';
    return 'proneAim';
  }

  facing(e) { return (this.aimSt || this.target).pos; }

  update(dt) {
    const g = this.game;
    const alive = aliveMembers(this);
    this.glint.visible = false;
    if (!alive.length) {
      this.done = true;
      if (!this.withdrawn) g.notify('Sniper team eliminated', 'good');
      return;
    }
    let sniper = alive.find((e) => e.teamRole === 'sniper');
    if (!sniper) {
      // The spotter takes over the rifle.
      sniper = alive[0]; sniper.teamRole = 'sniper'; sniper.post = this.posts[0];
      if (sniper.state === 'mortarCrew') sniper.state = 'mortarRun';
      g.notify('Sniper down: his spotter has picked up the rifle', 'info');
    }
    if (!this.deployed) {
      if (alive.every((e) => e.state === 'mortarCrew')) {
        this.deployed = true;
        if (!this.announced) {
          this.announced = true;
          g.notify(`Sniper in the field, ${Math.round(this.spot.distanceTo(g.playerPos))} m: watch for the scope glint`, 'warn');
        }
      }
      return;
    }
    if (this.withdrawn) return;
    if (this.target.overrun) this.target = g.pickStation(this.spot);
    this.revealT -= dt;
    if (sniper.state !== 'mortarCrew') { this.glintT = 0; return; }

    // Rounds cracking past make him put his head down; enough of it and he moves.
    if (sniper.suppress > 1.4 && this.duckT <= 0) {
      this.duckT = 2 + Math.random() * 2; this.glintT = 0; this.aimT = Math.max(this.aimT, 2.5);
      if (sniper.suppress > 3 && this.shotsHere > 0) { this.relocate(); return; }
    }
    if (this.duckT > 0) { this.duckT -= dt; return; }

    const night = g.weather.cur.night;
    if (this.glintT > 0) {
      this.glintT -= dt;
      // Sun on the scope lens: only in daylight, washed out by fog and rain.
      const k = (1 - night) * (0.35 + 0.65 * g.weather.cur.vis);
      if (k > 0.05) {
        sniper.rig.parts.head.getWorldPosition(_v);
        const toT = _v2.copy(this.aimSt.aimPos).sub(_v).normalize();
        this.glint.position.copy(_v).addScaledVector(toT, 0.35);
        this.glint.position.y += 0.05;
        const pulse = 0.55 + 0.45 * Math.sin(g.time * 23) * Math.sin(g.time * 7.3);
        this.glint.material.opacity = k * pulse;
        this.glint.scale.setScalar(0.035 + 0.02 * pulse);
        this.glint.visible = true;
      }
      if (this.glintT <= 0) this.fire(sniper);
      return;
    }
    // Searching for a target through the scope. At night he waits for something to show.
    this.aimT -= dt * (0.35 + 0.65 * g.weather.visibility);
    if (this.aimT <= 0) {
      // Pick his victim: the player's gun draws him most, then any manned gun.
      const opts = g.stations.filter((st) => !st.overrun && (st.isPlayer || st.crew.alive));
      let best = null, bs = -1;
      for (const st of opts) {
        const s = (st.isPlayer ? 1.4 : 1) * (st === this.target ? 1.3 : 1) * (0.6 + Math.random() * 0.8) * (st === this.aimSt ? 1.2 : 1);
        if (s > bs) { bs = s; best = st; }
      }
      if (!best) { this.aimT = 3; return; }
      if (best !== this.aimSt) this.streak = 0;
      this.aimSt = best;
      this.glintT = 1.1 + Math.random() * 0.8;
    }
  }

  fire(sniper) {
    const g = this.game, st = this.aimSt;
    sniper.rig.muzzle.getWorldPosition(_v);
    g.particles.fire.spawn(_v, { x: 0, y: 0, z: 0 }, 0.18, 0xffd27a, 0.07);
    for (let i = 0; i < 4; i++) g.particles.smoke.spawn(_v, { x: (Math.random() - 0.5) * 0.6, y: 0.4, z: (Math.random() - 0.5) * 0.6 }, 0.3, 0xb0aea4, 1.6);
    const dist = _v.distanceTo(g.playerPos);
    g.audio.sniperShot(dist, g.panOf(_v));
    this.revealT = 9; this.shots++; this.shotsHere++;
    // Every shot at the same gun is better laid; a spotter calling corrections helps.
    const spotter = aliveMembers(this).length > 1;
    let p = Math.min(0.85, 0.42 + this.streak * 0.14) * (0.35 + 0.65 * g.weather.visibility) * (spotter ? 1 : 0.8);
    if (sniper.inj.armL || sniper.inj.armR) p *= 0.5;
    this.streak++;
    const travel = st.aimPos.distanceTo(_v) / 800;
    setTimeout(() => {
      if (g.over) return;
      if (Math.random() < p) {
        if (st.isPlayer) {
          g.hitStation(st, 26 + Math.round(Math.random() * 12));
          g.shake = Math.min(1.2, g.shake + 0.5);
          g.notify('Sniper hit!', 'bad');
        } else st.hurt(55 + Math.random() * 40, 'shot');
      } else {
        if (st.isPlayer) g.audio.snap();
        g.bagHit(st, 2, sniper.pos);
        const a = angleTo(st.pos, sniper.pos) + (Math.random() - 0.5) * 0.9;
        g.particles.dirt(new THREE.Vector3(st.pos.x + Math.sin(a) * 1.5, st.ground + 0.8, st.pos.z + Math.cos(a) * 1.5));
        if (!st.isPlayer) st.pressure += 0.4;
      }
    }, travel * 1000);
    this.aimT = 5 + Math.random() * 5;
    if (this.shotsHere >= 3 + (Math.random() * 2 | 0)) this.relocate();
  }

  dispose() { this.game.scene.remove(this.glint); }
}

// ------------------------------------------------------------ machine-gun nest
const bagGeo = new THREE.BoxGeometry(0.5, 0.24, 0.3);
const bagMat = new THREE.MeshLambertMaterial({ color: 0x8a7a55, flatShading: true });
const gunMat = new THREE.MeshLambertMaterial({ color: 0x1e1f1c, flatShading: true });
const GUN = {
  body: new THREE.BoxGeometry(0.1, 0.12, 0.6),
  barrel: new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6).rotateX(Math.PI / 2),
  stock: new THREE.BoxGeometry(0.07, 0.1, 0.3),
  leg: new THREE.BoxGeometry(0.02, 0.32, 0.02),
  box: new THREE.BoxGeometry(0.12, 0.14, 0.22),
};
const BAG_LAYERS = 3, BAG_ARC = 7;

/** Gun team: digs in 40-60 m out behind sandbags and rakes a nest with long bursts. */
export class MGNest {
  constructor(game) {
    this.game = game; this.kind = 'mg';
    this.target = game.pickStation(new THREE.Vector3((Math.random() - 0.5) * 60, 0, 0), 20);
    this.members = []; this.deployed = false; this.withdrawn = false; this.done = false;
    this.built = 0; this.buildAcc = 0; this.digT = 0;
    this.burst = 0; this.pauseT = 2; this.fireAcc = 0; this.rounds = 0; this.bursts = 0;
    this.heat = 0; this.barrelT = 0; this.belt = 100; this.reloadT = 0; this.takeoverT = 0;
    const x = clamp(this.target.pos.x + (Math.random() - 0.5) * 36, -55, 55), z = -42 - Math.random() * 18;
    this.spot = new THREE.Vector3(x, heightAt(x, z), z);
    this.face = angleTo(this.spot, this.target.pos);

    // Sandbag arc in front of the gun, raised a bag at a time while they dig in.
    this.group = new THREE.Group();
    this.group.position.copy(this.spot); this.group.rotation.y = this.face;
    game.scene.add(this.group);
    const n = BAG_LAYERS * BAG_ARC;
    this.bags = new THREE.InstancedMesh(bagGeo, bagMat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
    let i = 0;
    for (let l = 0; l < BAG_LAYERS; l++) {
      for (let k = 0; k < BAG_ARC; k++) {
        const a = ((k + (l % 2) * 0.5) / (BAG_ARC - 1) - 0.5) * 2.4;
        q.setFromAxisAngle(_v.set(0, 1, 0), a + (Math.random() - 0.5) * 0.15);
        m.compose(_v2.set(Math.sin(a) * 1.15, 0.1 + l * 0.22, Math.cos(a) * 1.15), q, sc);
        this.bags.setMatrixAt(i++, m);
      }
    }
    this.bags.computeBoundingSphere();
    this.bags.count = 0;
    this.group.add(this.bags);
    game.env.props.push(this.bags); // bullets stop in the sandbags

    // The gun on its bipod, resting on the parapet.
    this.gun = new THREE.Group();
    this.gun.position.set(0, 0.88, 0.5); this.gun.scale.setScalar(1.3);
    const body = new THREE.Mesh(GUN.body, gunMat); this.gun.add(body);
    const barrel = new THREE.Mesh(GUN.barrel, gunMat); barrel.position.set(0, 0.01, 0.55); this.gun.add(barrel);
    const stock = new THREE.Mesh(GUN.stock, gunMat); stock.position.set(0, -0.02, -0.42); this.gun.add(stock);
    for (const s of [-1, 1]) { const l = new THREE.Mesh(GUN.leg, gunMat); l.position.set(s * 0.07, -0.13, 0.62); l.rotation.z = s * 0.35; this.gun.add(l); }
    const box = new THREE.Mesh(GUN.box, gunMat); box.position.set(-0.13, -0.05, 0.02); this.gun.add(box);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.01, 0.88); this.gun.add(this.muzzle);
    this.gun.visible = false;
    this.group.add(this.gun);

    const local = (lx, lz) => new THREE.Vector3(lx, 0, lz).applyAxisAngle(_v.set(0, 1, 0), this.face).add(this.spot);
    this.gunnerPost = local(0, -0.1);
    this.posts = [this.gunnerPost, local(0.75, -0.2), local(-1.5, 0.3)];
    for (const p of this.posts) p.y = heightAt(p.x, p.z);
    ['gunner', 'loader', 'rifleman'].forEach((role, i) => {
      const e = game.spawnEnemy({ weapon: role === 'rifleman' ? 'rifle' : 'none', archetype: i === 0 ? 'veteran' : undefined,
        x: x + (i - 1) * 2.5, z: -110 - Math.random() * 5 });
      e.team = this; e.teamRole = role; e.post = this.posts[i]; e.target = this.target;
      e.state = 'mortarRun'; e.loadT = 0; e.bounty = role === 'gunner' ? 150 : 50;
      this.members.push(e);
    });
  }

  pose(e, dt) {
    if (e.teamRole === 'gunner') return e.suppress > 2.2 ? 'crouch' : 'mg';
    if (e.teamRole === 'loader') return this.built < BAG_LAYERS * BAG_ARC ? 'treat' : 'crouch';
    // Rifleman covers the gun from beside the nest.
    e.fireT -= dt;
    if (this.deployed && e.fireT <= 0 && e.suppress < 1.5) {
      this.game.enemyShoot(e, e.pos.distanceTo(this.target.aimPos));
      e.fireT = 2 + Math.random() * 2;
    }
    return e.suppress > 1.5 ? 'crouch' : 'kneel';
  }

  facing() { return this.target.pos; }

  update(dt) {
    const g = this.game;
    const alive = aliveMembers(this);
    if (!alive.length) {
      if (!this.done && !this.withdrawn && this.deployed) g.notify('Enemy machine gun silenced', 'good');
      this.done = true;
      return;
    }
    if (this.target.overrun) { this.target = g.pickStation(this.spot); }
    const atPost = alive.filter((e) => e.state === 'mortarCrew');
    const total = BAG_LAYERS * BAG_ARC;
    // Dig in: anyone at the nest fills and stacks bags until the parapet is up.
    if (this.built < total) {
      if (!atPost.length) return;
      this.buildAcc += dt * atPost.length * 1.6;
      this.digT -= dt;
      if (this.digT <= 0) { this.digT = 0.45; g.audio.dig(this.spot.distanceTo(g.playerPos), g.panOf(this.spot)); }
      while (this.buildAcc >= 1 && this.built < total) { this.buildAcc--; this.built++; }
      this.bags.count = this.built;
      if (this.built >= total) {
        this.deployed = true; this.gun.visible = true;
        g.notify(`Enemy machine gun dug in, ${Math.round(this.spot.distanceTo(g.playerPos))} m out`, 'warn');
      }
      return;
    }
    if (this.withdrawn) return;
    // Whoever is left takes over the gun.
    let gunner = alive.find((e) => e.teamRole === 'gunner');
    if (!gunner) {
      const next = alive.find((e) => e.teamRole === 'loader') || alive[0];
      next.teamRole = 'gunner'; next.post = this.gunnerPost; next.state = 'mortarRun';
      this.takeoverT = 1.5; this.burst = 0;
      return;
    }
    if (gunner.state !== 'mortarCrew') { this.burst = 0; return; }
    if (this.takeoverT > 0) { this.takeoverT -= dt; return; }

    // Traverse onto the target with a little wander.
    const want = angleTo(this.spot, this.target.pos) - this.face + Math.sin(g.time * 1.7) * 0.03;
    this.gun.rotation.y += (want - this.gun.rotation.y) * Math.min(1, dt * 3);
    this.gun.rotation.x = -0.02 + Math.sin(g.time * 2.3) * 0.01;

    this.heat = Math.max(0, this.heat - dt * 0.08);
    if (this.barrelT > 0) { this.barrelT -= dt; return; }       // changing the hot barrel
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.belt = 100; return; }
    const pinned = gunner.suppress > 2.2;
    if (pinned) { this.burst = 0; return; }
    if (this.burst <= 0) {
      this.pauseT -= dt;
      if (this.pauseT <= 0) { this.burst = 8 + (Math.random() * 14 | 0); this.bursts++; }
      return;
    }
    this.fireAcc += dt * 18;                                      // fast-firing: a tearing rattle
    while (this.fireAcc >= 1 && this.burst > 0) {
      this.fireAcc--; this.burst--;
      this.round(gunner);
      if (--this.belt <= 0) { this.reloadT = alive.length > 1 ? 4 : 7; this.burst = 0; }
      this.heat += 0.009;
      if (this.heat > 1) { this.heat = 0.3; this.barrelT = alive.length > 1 ? 5 : 8; this.burst = 0; }
    }
    if (this.burst <= 0) { this.fireAcc = 0; this.pauseT = 1.1 + Math.random() * 1.8; }
  }

  round(gunner) {
    const g = this.game, st = this.target;
    this.gun.updateMatrixWorld(true);
    this.muzzle.getWorldPosition(_v);
    if (this.rounds % 2 === 0) g.particles.fire.spawn(_v, { x: 0, y: 0, z: 0 }, 0.14, 0xffd27a, 0.05);
    if (Math.random() < 0.25) g.particles.smoke.spawn(_v, { x: 0, y: 0.5, z: 0 }, 0.18, 0x9a9a92, 1);
    const dist = _v.distanceTo(g.playerPos);
    g.audio.mgEnemy(dist, g.panOf(_v));
    // Ranging in over the first bursts; visibility and the gunner's wounds spoil it.
    const range = st.aimPos.distanceTo(_v);
    const lay = Math.min(1, 0.45 + this.bursts * 0.15);
    let p = (0.75 + (1 - st.cover) * 0.7) * 0.055 * lay * (0.4 + 0.6 * g.weather.visibility) * clamp(1.3 - range / 90, 0.5, 1.1);
    if (gunner.inj.armL || gunner.inj.armR) p *= 0.5;
    const hit = Math.random() < p;
    const a = angleTo(st.pos, _v) + (Math.random() - 0.5) * 1.6 * (1.2 - lay * 0.6);
    const end = hit ? st.aimPos.clone() : new THREE.Vector3(st.pos.x + Math.sin(a) * (1.2 + Math.random() * 3), st.ground + 0.3 + Math.random() * 1.4, st.pos.z + Math.cos(a) * (1.2 + Math.random() * 3));
    if (this.rounds++ % 2 === 0) g.incomingTracer(_v, st, hit);
    setTimeout(() => {
      if (g.over) return;
      if (hit) g.hitStation(st, 5 + Math.round(Math.random() * 4));
      else {
        if (Math.random() < 0.35) g.bagHit(st, 1, this.spot);
        else if (Math.random() < 0.4) g.particles.dirt(end);
        if (st.isPlayer) {
          if (Math.random() < 0.25) g.audio.snap();
          g.shake = Math.min(0.6, g.shake + 0.04);
        }
      }
      // Fire this close keeps a crew's head down.
      if (!st.isPlayer) st.pressure += 0.05;
    }, range / 750 * 1000);
  }

  dispose() {
    const g = this.game;
    g.scene.remove(this.group);
    const i = g.env.props.indexOf(this.bags);
    if (i >= 0) g.env.props.splice(i, 1);
    this.bags.dispose();
  }
}
