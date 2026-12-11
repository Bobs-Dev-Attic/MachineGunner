// The war in the air over the field, out of reach of the guns: something to look up at.
//
// Flak: dark puffs blossoming high up with a flash at the heart of each, and a dull cough a
// moment later. Dogfights: a few tiny fighters wheeling round each other far off, with specks
// of tracer between them, until one goes down trailing smoke. Bombers: a formation droning
// over at height on its way to the enemy's rear, flak bursting about it as it crosses; now and
// then one is hit and falls out of the formation.
//
// All of it is drawn small and hazed, inside the sky dome, so it reads as miles away.
//
// Heavy flak (a mission's `heavyFlak`, or now and then an endless battle at night with a raid
// going over): the barrage never lets up. Clusters every few seconds, bigger and higher, the
// bursts flickering on the night sky, streams of light flak tracer climbing from the ground far
// off, and bomber streams coming over more often.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _c = new THREE.Color();
const rnd = (a, b) => a + Math.random() * (b - a);

export class SkyWar {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group(); this.root.name = 'skywar';
    game.scene.add(this.root);
    const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, fog: false, transparent: true, depthWrite: false, ...o });
    this.planeMat = basic(0x2a2c2e, { opacity: 0.8 });
    this.puffMat = basic(0x2b2a28, { opacity: 0.6 });
    this.trailMat = basic(0x3a3936, { opacity: 0.5 });
    this.flashMat = basic(0xffc070, { blending: THREE.AdditiveBlending });
    this.tracerMat = basic(0xffd890, { blending: THREE.AdditiveBlending, opacity: 0.9 });
    this.ico = new THREE.IcosahedronGeometry(1, 0);
    this.tracerGeo = new THREE.BoxGeometry(0.06, 0.06, 2.5);
    this.bomberGeo = bomberGeometry();
    this.fighterGeo = fighterGeometry();
    this.puffs = [];     // flak puffs, flashes, smoke trails
    this.tracers = [];
    this.fights = [];
    this.flights = [];   // bomber formations
    this.reset();
  }

  reset() {
    for (const p of this.puffs) this.root.remove(p.m);
    for (const t of this.tracers) this.root.remove(t.m);
    for (const f of this.fights) this.endFight(f);
    for (const f of this.flights) this.endFlight(f);
    this.puffs = []; this.tracers = []; this.fights = []; this.flights = [];
    this.flakT = rnd(6, 18);
    this.fightT = rnd(25, 70);
    this.bomberT = rnd(40, 100);
    this.streamT = rnd(3, 8);
    this.raid = null; // decided once the battle's light is known (see heavy)
  }

  get on() { return this.game.opts.skyWar !== false && !this.game.mission?.noSkyWar; }
  get night() { return this.game.weather.cur.night > 0.5; }
  /** A heavy night (or day) of flak: the mission says so, or a raid is going over this battle. */
  get heavy() {
    const g = this.game;
    if (g.mission?.heavyFlak) return true;
    if (this.raid == null && g.time > 1) this.raid = g.mode !== 'campaign' && g.weather.tgt.night > 0.5 && Math.random() < 0.2;
    return !!this.raid;
  }

  /** Haze a silhouette into the sky, the more the farther and the thicker the weather. */
  tint() {
    const w = this.game.weather, c = w.cur;
    const horizon = w.skyState?.horizon || this.game.scene.fog.color;
    const k = Math.min(0.85, 0.35 + (c.cover || 0) * 0.3 + (c.mist || 0) * 0.4 + (1 - (c.vis ?? 1)) * 0.3);
    this.planeMat.color.set(0x24272a).lerp(horizon, k);
    this.puffMat.color.set(0x1c1b1a).lerp(horizon, k * 0.5);
    this.trailMat.color.set(0x4a4844).lerp(horizon, k * 0.6);
    const vis = this.night ? 0.15 : 1 - k * 0.4;
    this.planeMat.opacity = 0.85 * vis;
    this.puffMat.opacity = 0.8 * (this.night ? 0.25 : vis);
    this.trailMat.opacity = 0.5 * vis;
  }

  // ------------------------------------------------------------------ flak
  /** One shell bursting at `pos`: the flash, the puff and, far below, the cough. */
  burst(pos) {
    const g = this.game;
    const flash = new THREE.Mesh(this.ico, this.flashMat);
    // A heavy night of it: each burst a bright red-gold flash, seen through the cloud.
    const big = this.heavy && this.night;
    flash.position.copy(pos); flash.scale.setScalar(big ? 3 : 2);
    this.root.add(flash);
    this.puffs.push({ m: flash, t: 0, life: big ? 0.3 : 0.2, s0: big ? 3 : 2, s1: big ? 7.5 : 4, flash: true });
    const puff = new THREE.Mesh(this.ico, this.puffMat);
    puff.position.copy(pos); puff.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    this.root.add(puff);
    this.puffs.push({ m: puff, t: 0, life: rnd(8, 12), s0: 1.2, s1: rnd(8, 11), drift: true });
    const d = pos.distanceTo(g.playerPos) * 3;   // drawn near, heard as far as it looks
    g.audio.flak?.(d, g.panOf(pos));
    // At night each burst flickers on the sky and the cloud.
    if (this.night && g.booms) g.booms.sky = Math.min(1, g.booms.sky + (this.heavy ? 0.05 : 0.025));
  }

  /** A few rounds of flak somewhere over the enemy side, or round a formation. */
  flakCluster(at = null) {
    const g = this.game, P = g.playerPos;
    const heavy = this.heavy;
    const n = at ? 1 + (Math.random() * (heavy ? 4 : 2) | 0) : heavy ? 6 + (Math.random() * 7 | 0) : 3 + (Math.random() * 4 | 0);
    const cx = at ? at.x : P.x + rnd(-200, 200), cz = at ? at.z : P.z - rnd(heavy ? 60 : 120, 240);
    const cy = at ? at.y : P.y + (heavy ? rnd(150, 215) : rnd(110, 180));
    // Now and then you hear the guns themselves, far off on the enemy side.
    if (!g.over && Math.random() < 0.4) g.audio.aaFire?.(rnd(650, 950), THREE.MathUtils.clamp((cx - P.x) / 250, -0.8, 0.8));
    for (let i = 0; i < n; i++) {
      const delay = i * rnd(0.25, 0.8);
      const pos = new THREE.Vector3(cx + rnd(-25, 25), cy + rnd(-12, 12), cz + rnd(-25, 25));
      this.keepIn(pos);
      this.pending = this.pending || [];
      this.pending.push({ t: delay, pos });
    }
  }

  /** Keep it inside the sky dome, round the gunner. */
  keepIn(pos) {
    const P = this.game.playerPos;
    _v.subVectors(pos, P);
    const L = _v.length();
    if (L > 255) pos.copy(P).addScaledVector(_v, 255 / L);
    return pos;
  }

  // ------------------------------------------------------------------ dogfights
  startFight() {
    const g = this.game, P = g.playerPos;
    const a = rnd(-Math.PI * 0.85, -Math.PI * 0.15);   // somewhere ahead, left to right
    const R = rnd(150, 210);
    const f = {
      c: new THREE.Vector3(P.x + Math.cos(a) * R, P.y + rnd(55, 95), P.z + Math.sin(a) * R),
      drift: new THREE.Vector3(rnd(-3, 3), 0, rnd(-3, 3)),
      planes: [], t: 0, life: rnd(40, 70), fade: 0,
    };
    const n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.fighterGeo, this.planeMat); m.scale.setScalar(1.6);
      this.root.add(m);
      f.planes.push({ m, r: rnd(18, 45), w: rnd(0.35, 0.6) * (Math.random() < 0.5 ? -1 : 1), ph: rnd(0, 6.3), y: rnd(-10, 10), yw: rnd(0.3, 0.8),
        gunT: rnd(1, 4), down: false, smokeT: 0, vel: new THREE.Vector3(), prev: new THREE.Vector3() });
    }
    this.fights.push(f);
  }

  endFight(f) { for (const p of f.planes) this.root.remove(p.m); f.done = true; }

  updateFight(f, dt) {
    const g = this.game;
    f.t += dt;
    f.c.addScaledVector(f.drift, dt);
    for (const p of f.planes) {
      if (p.m.parent == null) continue;
      p.prev.copy(p.m.position);
      if (!p.down) {
        // Wheeling round each other: circles of different sizes, climbing and diving.
        p.ph += p.w * dt;
        p.m.position.set(f.c.x + Math.cos(p.ph) * p.r, f.c.y + p.y + Math.sin(p.ph * 2 + p.yw) * 9, f.c.z + Math.sin(p.ph) * p.r * 0.8);
        p.vel.subVectors(p.m.position, p.prev).divideScalar(Math.max(dt, 1e-3));
        // A squirt of fire at whoever is in front.
        if ((p.gunT -= dt) <= 0 && f.t < f.life) {
          p.gunT = rnd(1.5, 5);
          const n = 4 + (Math.random() * 4 | 0);
          for (let i = 0; i < n; i++) this.tracer(p.m.position, p.vel, i * 0.06);
          if (!this.night || Math.random() < 0.5) g.audio.planeGuns?.(p.m.position.distanceTo(g.playerPos) * 2.5, g.panOf(p.m.position));
        }
      } else {
        // Hit: nose down, smoking, falling away below the horizon.
        p.vel.y -= 9.8 * dt * 0.6;
        p.m.position.addScaledVector(p.vel, dt);
        if ((p.smokeT -= dt) <= 0) { p.smokeT = 0.12; this.trail(p.m.position, 0.7); }
        if (p.m.position.y < g.playerPos.y + 15) this.root.remove(p.m);
      }
      if (p.vel.lengthSq() > 0.01) p.m.lookAt(_v.copy(p.m.position).add(p.vel));
      if (!p.down) p.m.rotateZ(-Math.sign(p.w) * 0.7);
    }
    // Before it breaks up, somebody always gets shot down.
    if (f.t > f.life * 0.6 && !f.kill) {
      f.kill = true;
      const p = f.planes[(Math.random() * f.planes.length) | 0];
      p.down = true; p.vel.multiplyScalar(0.7); p.vel.y = Math.min(p.vel.y, -4);
      this.burst(p.m.position.clone());
      g.radio?.planeDown(false);
    }
    // Then they scatter and are gone.
    if (f.t > f.life) {
      f.fade += dt;
      for (const p of f.planes) if (!p.down) p.r += dt * 25;
      if (f.fade > 6) this.endFight(f);
    }
  }

  tracer(from, vel, delay, life = 0.7) {
    const m = new THREE.Mesh(this.tracerGeo, this.tracerMat);
    const d = _v.copy(vel).normalize();
    m.position.copy(from); m.lookAt(_v.copy(from).add(d));
    m.visible = false;
    this.root.add(m);
    this.tracers.push({ m, v: d.clone().multiplyScalar(90).add(vel), t: -delay, life });
  }

  /** Light flak hosing up from the ground far off: a stream of tracer climbing and fading. */
  tracerStream() {
    const P = this.game.playerPos;
    const from = new THREE.Vector3(P.x + rnd(-230, 230), P.y + rnd(0, 6), P.z - rnd(150, 240));
    this.keepIn(from);
    const a = rnd(-0.5, 0.5), el = rnd(0.95, 1.3);
    const n = 8 + (Math.random() * 10 | 0);
    for (let i = 0; i < n; i++) {
      // The gunner swings his gun a little as he fires: the stream bends across the sky.
      const sw = a + i * rnd(-0.012, 0.025), e2 = el + i * rnd(-0.01, 0.01);
      const v = new THREE.Vector3(Math.sin(sw) * Math.cos(e2), Math.sin(e2), -0.25 * Math.cos(e2)).multiplyScalar(20);
      this.tracer(from, v, i * rnd(0.09, 0.16), 1.6);
    }
  }

  // ------------------------------------------------------------------ bombers
  startFlight() {
    const g = this.game, P = g.playerPos;
    // Over our heads towards the enemy's rear, or crossing the front from side to side.
    const across = Math.random() < 0.35;
    const off = rnd(-130, 130);
    const from = across ? new THREE.Vector3(P.x - 260 * Math.sign(off || 1), 0, P.z - rnd(60, 150))
      : new THREE.Vector3(P.x + off, 0, P.z + 240);
    const dir = across ? new THREE.Vector3(Math.sign(off || 1), 0, rnd(-0.15, 0.15)).normalize() : new THREE.Vector3(rnd(-0.2, 0.2), 0, -1).normalize();
    const alt = P.y + rnd(150, 190);
    const n = [6, 9, 12][(Math.random() * 3) | 0];
    const f = { pos: from.setY(alt), dir, speed: rnd(17, 22), planes: [], t: 0, snd: g.audio.engine('plane'), flakT: 4 };
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    for (let i = 0; i < n; i++) {
      // Boxes of three in a V, stepped up and back.
      const box = (i / 3) | 0, k = i % 3;
      const bx = (box % 2 ? 1 : -1) * Math.ceil(box / 2) * 22, bz = -box * 9 - (k ? 7 : 0);
      const o = new THREE.Vector3().addScaledVector(side, bx + (k === 1 ? -8 : k === 2 ? 8 : 0)).addScaledVector(dir, bz);
      o.y = (box % 3) * 4 - (k ? 1.5 : 0);
      const m = new THREE.Mesh(this.bomberGeo, this.planeMat);
      this.root.add(m);
      f.planes.push({ m, o, down: false, vel: new THREE.Vector3(), smokeT: 0, bob: rnd(0, 6) });
    }
    this.flights.push(f);
    if (!this.night) g.notify?.('Bombers going over', 'info');
  }

  endFlight(f) {
    for (const p of f.planes) this.root.remove(p.m);
    f.snd?.stop(); f.done = true;
  }

  updateFlight(f, dt) {
    const g = this.game, P = g.playerPos;
    f.t += dt;
    f.pos.addScaledVector(f.dir, f.speed * dt);
    let near = Infinity, nearP = null;
    for (const p of f.planes) {
      if (p.m.parent == null) continue;
      if (!p.down) {
        p.bob += dt;
        p.m.position.copy(f.pos).add(p.o); p.m.position.y += Math.sin(p.bob * 0.7) * 0.6;
        p.m.lookAt(_v.copy(p.m.position).add(f.dir));
      } else {
        p.vel.y -= 9.8 * dt * 0.4;
        p.m.position.addScaledVector(p.vel, dt);
        p.m.lookAt(_v.copy(p.m.position).add(p.vel)); p.m.rotateZ(f.t * 0.8);
        if ((p.smokeT -= dt) <= 0) { p.smokeT = 0.15; this.trail(p.m.position, 1.3); }
        if (p.m.position.y < P.y + 20) this.root.remove(p.m);
      }
      // Fade at the dome's edge.
      const d = p.m.position.distanceTo(P);
      p.m.visible = d < 280;
      if (d < near) { near = d; nearP = p.m.position; }
    }
    // The drone of many engines, swelling as they come over.
    if (nearP) f.snd.set(Math.max(0, 1 - near / 300) * 0.55, g.panOf(nearP), 0.42);
    // Over the enemy side, their flak reaches up for the formation.
    const over = (f.pos.z - P.z) < -40;
    if (over && (f.flakT -= dt) <= 0) {
      f.flakT = rnd(0.5, 1.6);
      const live = f.planes.filter((p) => !p.down && p.m.parent);
      if (live.length) {
        const t = live[(Math.random() * live.length) | 0].m.position;
        this.flakCluster(_v.set(t.x + rnd(-30, 30), t.y + rnd(-10, 8), t.z + rnd(-30, 30)).clone());
        // Once in a while a bomber is hit and drops out.
        if (Math.random() < 0.035 && live.length > 3) {
          const p = live[(Math.random() * live.length) | 0];
          p.down = true; p.vel.copy(f.dir).multiplyScalar(f.speed * 0.8); p.vel.y = -1;
          this.burst(p.m.position.clone());
          g.radio?.planeDown(true);
        }
      }
    }
    // Gone beyond the dome.
    _v.subVectors(f.pos, P); _v.y = 0;
    if (f.t > 8 && _v.length() > 300 && _v.dot(f.dir) > 0) this.endFlight(f);
  }

  /** A puff of smoke trailing from a stricken aircraft. */
  trail(pos, size) {
    const m = new THREE.Mesh(this.ico, this.trailMat);
    m.position.copy(pos);
    this.root.add(m);
    this.puffs.push({ m, t: 0, life: rnd(4, 6), s0: size * 0.5, s1: size * 2.5, drift: true });
  }

  update(dt) {
    const g = this.game;
    if (!this.on) {
      if (this.fights.length || this.flights.length) this.reset();
      return;
    }
    this.tint();
    const night = this.night;
    // What comes along next.
    const heavy = this.heavy;
    if ((this.flakT -= dt) <= 0) { this.flakT = heavy ? (night ? rnd(1.5, 4) : rnd(3, 7)) : night ? rnd(10, 25) : rnd(14, 40); this.flakCluster(); }
    if (heavy && night && (this.streamT -= dt) <= 0) { this.streamT = rnd(2.5, 7); this.tracerStream(); }
    if ((this.fightT -= dt) <= 0) {
      this.fightT = rnd(70, 150);
      if (!night && this.fights.length === 0) this.startFight();
    }
    if ((this.bomberT -= dt) <= 0) {
      this.bomberT = heavy ? rnd(45, 90) : rnd(110, 220);
      if (this.flights.length === 0) this.startFlight();
    }
    if (this.pending) {
      for (const q of this.pending) if ((q.t -= dt) <= 0) { this.burst(q.pos); q.done = true; }
      this.pending = this.pending.filter((q) => !q.done);
    }
    for (const f of this.fights) this.updateFight(f, dt);
    for (const f of this.flights) this.updateFlight(f, dt);
    if (this.fights.some((f) => f.done)) this.fights = this.fights.filter((f) => !f.done);
    if (this.flights.some((f) => f.done)) this.flights = this.flights.filter((f) => !f.done);
    const w = g.wind;
    for (const p of this.puffs) {
      p.t += dt;
      const k = Math.min(1, p.t / p.life);
      p.m.scale.setScalar(p.s0 + (p.s1 - p.s0) * (p.flash ? k : 1 - (1 - k) * (1 - k)));
      if (p.drift && w) { p.m.position.x += w.x * dt * 0.8; p.m.position.z += w.z * dt * 0.8; p.m.position.y += dt * 0.3; }
      if (p.t >= p.life) { this.root.remove(p.m); p.done = true; }
    }
    // Puffs thin out as they spread: share the material's opacity, but shrink the oldest away.
    if (this.puffs.some((p) => p.done)) this.puffs = this.puffs.filter((p) => !p.done);
    while (this.puffs.length > 220) this.root.remove(this.puffs.shift().m);
    for (const t of this.tracers) {
      t.t += dt;
      if (t.t < 0) continue;
      t.m.visible = true;
      t.m.position.addScaledVector(t.v, dt);
      if (t.t > t.life) { this.root.remove(t.m); t.done = true; }
    }
    if (this.tracers.some((t) => t.done)) this.tracers = this.tracers.filter((t) => !t.done);
  }

  /** Stop the drone when the game is paused or left. */
  silence() { for (const f of this.flights) f.snd?.set(0, 0, 0.42); }
}

/** A four-engined bomber, drawn about a fifth size: it flies inside the sky dome. Nose to +z. */
function bomberGeometry() {
  const parts = [];
  const box = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); parts.push(b); };
  box(0.7, 0.7, 4.6, 0, 0, 0);          // fuselage
  box(7.4, 0.12, 0.9, 0, 0.05, 0.4);    // wing
  box(2.6, 0.1, 0.55, 0, 0.1, -2.1);    // tailplane
  box(0.1, 0.9, 0.6, 0, 0.5, -2.1);     // fin
  for (const x of [-2.6, -1.3, 1.3, 2.6]) box(0.3, 0.3, 0.8, x, 0, 0.75);   // engines
  return merge(parts);
}

/** A single-engined fighter, tiny: it is a long way off. Nose to +z. */
function fighterGeometry() {
  const parts = [];
  const box = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); parts.push(b); };
  box(0.32, 0.32, 2.2, 0, 0, 0);
  box(2.8, 0.06, 0.45, 0, 0, 0.3);
  box(1, 0.05, 0.3, 0, 0.05, -0.95);
  box(0.05, 0.4, 0.3, 0, 0.2, -0.95);
  return merge(parts);
}

function merge(parts) {
  // Small merge without the utils import: positions and normals only.
  let n = 0; for (const p of parts) n += p.index.count;
  const pos = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const a = p.attributes.position, idx = p.index.array;
    for (let i = 0; i < idx.length; i++) { const j = idx[i]; pos[o++] = a.getX(j); pos[o++] = a.getY(j); pos[o++] = a.getZ(j); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
